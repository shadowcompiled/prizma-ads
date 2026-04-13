// lib/costs.ts
// Cost estimation for each generation step.
// All prices in USD. Update if provider pricing changes.
//
// Pipeline per generation:
//   1. Competitor research  — 4 Tavily searches ($0.004 each)
//   2. Trend research       — 1 Tavily search
//   3. Content (Gemini text)— input + output tokens
//   4. Images               — per slide × model price
//   5. Audio (reel only)    — ElevenLabs chars
//   6. Video (reel only)    — Remotion self-hosted, no API cost

// ── Pricing table ─────────────────────────────────────────────────────────────

const PRICING = {
  // Gemini text generation (gemini-2.5-flash)
  gemini: {
    input_per_1m_tokens: 0.075,   // $0.075 / 1M input tokens
    output_per_1m_tokens: 0.30,   // $0.30  / 1M output tokens
  },

  // Nano Banana / Gemini image models (per generated image)
  image: {
    "gemini-3.1-flash-image-preview":      0.04,   // Nano Banana 2 — flash
    "gemini-3.0-pro-image-preview":        0.15,   // Nano Banana Pro — high quality
    "gemini-2.0-flash-exp-image-generation": 0.02, // older fallback
    "imagen-3.5-generate-001":             0.04,   // Imagen 3.5
    "imagen-3.5-generate-002":             0.04,
    default: 0.04,
  } as Record<string, number>,

  // ElevenLabs v3 TTS
  elevenlabs: {
    per_1000_chars: 0.30,   // $0.30 / 1k Hebrew chars
  },

  // Tavily search
  tavily: {
    trend_search: 0.004,       // 1 search for trend research
    competitor_searches: 0.016, // 4 competitor searches × $0.004
  },
} as const;

// ── Slide counts per post type ────────────────────────────────────────────────

export const SLIDE_COUNT: Record<string, number> = {
  carousel: 9,
  reel:     9,
  feed:     1,
  story:    1,
};

// ── Estimate types ─────────────────────────────────────────────────────────────

export interface CostBreakdown {
  research: number;      // Tavily trend search + competitor searches
  content: number;       // Gemini text generation
  images: number;        // Image model × slide count
  audio: number;         // ElevenLabs TTS (reel only)
  total: number;
  imageModel: string;
  imageCount: number;
  postType: string;
}

// ── Per-type estimates ────────────────────────────────────────────────────────

/**
 * Estimate cost for a specific post type before generation runs.
 * Uses empirical token counts from real runs.
 */
export function estimateCost(options: {
  imageModel: string;
  postType?: string;      // "carousel" | "reel" | "feed" | "story"
  /** @deprecated use postType instead */
  slideCount?: number;
  includeResearch?: boolean;
  includeAudio?: boolean;
}): CostBreakdown {
  const {
    imageModel,
    postType = "carousel",
    includeResearch = true,
  } = options;

  const slideCount = options.slideCount ?? SLIDE_COUNT[postType] ?? 9;
  const includeAudio = options.includeAudio ?? postType === "reel";

  // Research: trend search + competitor searches (4 Tavily calls per generation)
  const research = includeResearch
    ? PRICING.tavily.trend_search + PRICING.tavily.competitor_searches
    : 0;

  // Content: ~2500 input tokens (system prompt + research block), ~2200 output
  // Hebrew tokenizes at ~2x English so output is heavier
  const content = tokensToUsd(2500, 2200);

  // Images: slide count × model price
  const pricePerImage = PRICING.image[imageModel] ?? PRICING.image.default;
  const images = slideCount * pricePerImage;

  // Audio: hook (~70 chars) + slide 1 (~50 chars) + slide 2 (~50 chars) ≈ 170 chars
  const audio = includeAudio ? charsToUsd(170) : 0;

  const total = research + content + images + audio;

  return {
    research: round(research),
    content: round(content),
    images: round(images),
    audio: round(audio),
    total: round(total),
    imageModel,
    imageCount: slideCount,
    postType,
  };
}

/**
 * Estimates for all 4 post types in one call.
 * Used by the cost comparison UI.
 */
export function estimateAllTypes(imageModel: string): Record<string, CostBreakdown> {
  return {
    carousel: estimateCost({ imageModel, postType: "carousel" }),
    reel:     estimateCost({ imageModel, postType: "reel" }),
    feed:     estimateCost({ imageModel, postType: "feed" }),
    story:    estimateCost({ imageModel, postType: "story" }),
  };
}

// ── Post-generation actual cost ────────────────────────────────────────────────

/**
 * Calculate actual cost after generation completes.
 */
export function calculateActualCost(options: {
  inputTokens: number;
  outputTokens: number;
  imageModel: string;
  imagesGenerated: number;
  audioChars?: number;
  tavilySearches?: number;
  postType?: string;
}): CostBreakdown {
  const {
    inputTokens,
    outputTokens,
    imageModel,
    imagesGenerated,
    audioChars = 0,
    tavilySearches = 5,  // 1 trend + 4 competitor searches
    postType = "carousel",
  } = options;

  const research = tavilySearches * PRICING.tavily.trend_search;
  const content = tokensToUsd(inputTokens, outputTokens);
  const pricePerImage = PRICING.image[imageModel] ?? PRICING.image.default;
  const images = imagesGenerated * pricePerImage;
  const audio = charsToUsd(audioChars);
  const total = research + content + images + audio;

  return {
    research: round(research),
    content: round(content),
    images: round(images),
    audio: round(audio),
    total: round(total),
    imageModel,
    imageCount: imagesGenerated,
    postType,
  };
}

// ── Daily / monthly projections ───────────────────────────────────────────────

export function estimateDailyCost(imageModel: string): {
  perPillar: CostBreakdown;
  daily: number;
  monthly: number;
} {
  // Daily CRON generates 5 carousel posts (one per pillar)
  const perPillar = estimateCost({ imageModel, postType: "carousel" });
  const daily = round(perPillar.total * 5);
  const monthly = round(daily * 30);
  return { perPillar, daily, monthly };
}

// ── Formatting ────────────────────────────────────────────────────────────────

export function formatCost(usd: number): string {
  if (usd < 0.01) return `<$0.01`;
  return `$${usd.toFixed(2)}`;
}

export function formatCostBreakdown(c: CostBreakdown): string {
  const lines = [
    `תמונות (${c.imageCount}×): ${formatCost(c.images)}`,
    `טקסט: ${formatCost(c.content)}`,
    `אודיו: ${formatCost(c.audio)}`,
    `מחקר: ${formatCost(c.research)}`,
    `סה״כ: ${formatCost(c.total)}`,
  ];
  return lines.join("\n");
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function tokensToUsd(inputTokens: number, outputTokens: number): number {
  return (
    (inputTokens / 1_000_000) * PRICING.gemini.input_per_1m_tokens +
    (outputTokens / 1_000_000) * PRICING.gemini.output_per_1m_tokens
  );
}

function charsToUsd(chars: number): number {
  return (chars / 1000) * PRICING.elevenlabs.per_1000_chars;
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
