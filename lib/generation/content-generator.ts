// lib/generation/content-generator.ts
// Combines research context + brand config + Gemini 2.0 Flash to produce
// structured Hebrew post content with English image prompts.

import { callGemini } from "./gemini";
import { callGeminiBatch } from "./gemini-batch";
import { mailflow, getPillarConfig, type PillarKey } from "@/lib/config/mailflow";
import { prisma } from "@/lib/prisma";
import type { ResearchCache } from "@prisma/client";

export type { PillarKey } from "@/lib/config/mailflow";
export type PostTypeKey = "feed" | "story" | "reel" | "carousel";

export interface GeneratedPost {
  hook: string;            // First Hebrew line — the scroll-stopper
  caption: string;         // Full Hebrew caption
  hashtags: string[];      // 15-20 hashtags (no #)
  slide_texts: string[];   // 8-10 Hebrew strings, one per carousel slide
  image_prompts: string[]; // 8-10 English prompts for Nano Banana 2
  tts_script: string;      // hook + first 2 slides — sent to ElevenLabs
  tokens_used: number;
  pillar: PillarKey;
  post_type: PostTypeKey;
}

export class ContentGenerationError extends Error {
  constructor(message: string, public readonly rawText?: string) {
    super(message);
    this.name = "ContentGenerationError";
  }
}

/**
 * Generate a structured social media post for a given pillar.
 * Injects research context if available to improve content quality.
 */
export async function generatePost(
  pillar: PillarKey,
  postType: PostTypeKey = "carousel",
  research: ResearchCache | null = null
): Promise<GeneratedPost> {
  const config = getPillarConfig(pillar);
  const start = Date.now();
  const model = process.env.GEMINI_MODEL ?? "gemini-2.0-flash-exp";

  const userPrompt = buildUserPrompt(config, research, postType);

  // ── Call Gemini ────────────────────────────────────────────────────────────
  let rawText = "";
  let tokensUsed = 0;

  try {
    const result = await callGemini(mailflow.systemPrompt, userPrompt, {
      maxOutputTokens: 8000,  // Hebrew tokenizes at ~15 tokens/word; full post needs ~4500 tokens
      temperature: 0.85,
    });
    rawText = result.text;
    tokensUsed = result.tokensUsed;
  } catch (error) {
    await logGeneration(pillar, postType, "content", model, 0, false, String(error), Date.now() - start);
    throw new ContentGenerationError(`Gemini API call failed: ${error}`, rawText);
  }

  // ── Parse JSON output ──────────────────────────────────────────────────────
  try {
    const post = parseGeneratedPost(rawText, tokensUsed, pillar, postType);
    await logGeneration(pillar, postType, "content", model, tokensUsed, true, undefined, Date.now() - start);
    return post;
  } catch (parseErr) {
    await logGeneration(pillar, postType, "content", model, tokensUsed, false, `JSON parse failed: ${parseErr}`, Date.now() - start);
    throw new ContentGenerationError("Failed to parse Gemini JSON output", rawText);
  }
}

// ── Batch Generation (50% cost via Gemini Batch API) ─────────────────────────

/**
 * Generate posts for multiple pillars in a single Gemini Batch API job.
 * Costs 50% less than sequential generatePost() calls.
 *
 * Use this in CRON jobs (non-interactive, can afford to wait for batch results).
 * Falls back to sequential generatePost() if the batch API is unavailable or fails.
 *
 * @param pillars    List of pillars to generate (e.g. all 5 for daily CRON)
 * @param researchMap  Pre-fetched research keyed by pillar
 * @param postType   "carousel" for all daily posts
 */
export async function generateAllPostsBatch(
  pillars: PillarKey[],
  researchMap: Map<PillarKey, ResearchCache | null>,
  postType: PostTypeKey = "carousel"
): Promise<Map<PillarKey, GeneratedPost>> {
  const start = Date.now();
  const results = new Map<PillarKey, GeneratedPost>();

  // ── Build one request per pillar ──────────────────────────────────────────
  const batchInputs = pillars.map((pillar) => {
    const config = getPillarConfig(pillar);
    const research = researchMap.get(pillar) ?? null;
    const userPrompt = buildUserPrompt(config, research, postType);
    return {
      systemPrompt: mailflow.systemPrompt,
      userPrompt,
      maxOutputTokens: 8000,
      temperature: 0.85,
    };
  });

  console.log(`[batch-content] Submitting ${pillars.length} posts as a single batch job`);

  let batchResults;
  try {
    batchResults = await callGeminiBatch(batchInputs, {
      maxWaitMs: 45 * 60 * 1000,   // 45 minutes max (daily CRON has slack)
      pollIntervalMs: 30 * 1000,   // poll every 30s — small batches finish in 2-5min
    });
  } catch (batchErr) {
    console.error("[batch-content] Batch API failed, falling back to sequential:", batchErr instanceof Error ? batchErr.message : batchErr);
    // Fallback: generate each pillar sequentially
    for (const pillar of pillars) {
      const research = researchMap.get(pillar) ?? null;
      const post = await generatePost(pillar, postType, research);
      results.set(pillar, post);
    }
    return results;
  }

  // ── Parse results ─────────────────────────────────────────────────────────
  for (let i = 0; i < pillars.length; i++) {
    const pillar = pillars[i];
    const result = batchResults[i];

    if (result.error) {
      console.error(`[batch-content] Pillar ${pillar} failed in batch: ${result.error} — falling back to sync`);
      try {
        const research = researchMap.get(pillar) ?? null;
        const post = await generatePost(pillar, postType, research);
        results.set(pillar, post);
      } catch (syncErr) {
        console.error(`[batch-content] Sync fallback also failed for ${pillar}:`, syncErr);
      }
      continue;
    }

    try {
      const post = parseGeneratedPost(result.text, result.tokensUsed, pillar, postType);
      results.set(pillar, post);
      await logGeneration(pillar, postType, "content-batch", process.env.GEMINI_MODEL ?? "gemini-2.0-flash-exp", result.tokensUsed, true, undefined, Date.now() - start);
      console.log(`[batch-content] ✓ Pillar ${pillar} parsed (${result.tokensUsed} tokens)`);
    } catch (parseErr) {
      console.error(`[batch-content] Parse failed for ${pillar}:`, parseErr);
      await logGeneration(pillar, postType, "content-batch", process.env.GEMINI_MODEL ?? "gemini-2.0-flash-exp", result.tokensUsed, false, String(parseErr), Date.now() - start);
      // Sync fallback for this pillar
      try {
        const research = researchMap.get(pillar) ?? null;
        const post = await generatePost(pillar, postType, research);
        results.set(pillar, post);
      } catch (syncErr) {
        console.error(`[batch-content] Sync fallback also failed for ${pillar}:`, syncErr);
      }
    }
  }

  const successful = results.size;
  const failed = pillars.length - successful;
  console.log(`[batch-content] Done — ${successful} succeeded, ${failed} failed in ${Date.now() - start}ms`);
  return results;
}

// ── Shared prompt builder ─────────────────────────────────────────────────────

function buildUserPrompt(
  config: ReturnType<typeof getPillarConfig>,
  research: ResearchCache | null,
  postType: PostTypeKey
): string {
  let researchBlock = "";
  if (research) {
    const trendData = research.trend_data as Array<{ title: string; content: string }>;
    const hookData = research.hook_data as { hooks: string[]; insights: string[] };

    const topTrends = trendData
      .slice(0, 3)
      .map((t, i) => `${i + 1}. ${t.title}: ${t.content.slice(0, 120)}...`)
      .join("\n");

    const topHooks = hookData.hooks
      .slice(0, 5)
      .map((h, i) => `${i + 1}. ${h}`)
      .join("\n");

    const competitorLines = (hookData.insights ?? [])
      .filter((s: string) => s.startsWith("🏢"))
      .slice(0, 3)
      .map((s: string, i: number) => `${i + 1}. ${s.slice(2).trim()}`)
      .join("\n");

    researchBlock = `=== Recent Research (${new Date().toLocaleDateString("en-GB")}) ===
Relevant trends:
${topTrends}

Recommended hooks:
${topHooks}
${competitorLines ? `\nCompetitor insights (differentiate from these):\n${competitorLines}` : ""}
===

`;
  }

  return `${researchBlock}${config.geminiPrompt}

Post type: ${postType === "carousel" ? "carousel (9 slides)" : postType}

Requirements:
- hook: single scroll-stopping Hebrew line, up to 15 words
- caption: up to 100 Hebrew words, include CTA: "${mailflow.cta.text}"
- hashtags: ${mailflow.hashtagsBase.length} base hashtags + 5-8 topic-specific ones (no # symbol)
- slide_texts: exactly 9 items — one per slide, in Hebrew
- image_prompts: exactly 9 items — in English only. Each must be a photorealistic photography description (camera model, lens, lighting, real scene). No illustrations, no text in image, no graphics. Vary framing: wide → medium → close-up

Return JSON only:`;
}

// ── Shared result parser ──────────────────────────────────────────────────────

function parseGeneratedPost(
  rawText: string,
  tokensUsed: number,
  pillar: PillarKey,
  postType: PostTypeKey
): GeneratedPost {
  const config = getPillarConfig(pillar);
  const cleaned = rawText.trim();
  let jsonStr: string;

  if (cleaned.startsWith("{")) {
    jsonStr = cleaned;
  } else {
    const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fenceMatch) {
      jsonStr = fenceMatch[1].trim();
    } else {
      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      if (firstBrace === -1 || lastBrace === -1) throw new Error("No JSON block found");
      jsonStr = cleaned.slice(firstBrace, lastBrace + 1);
    }
  }

  jsonStr = sanitizeJsonLiterals(jsonStr);
  const parsed = JSON.parse(jsonStr) as {
    hook: string;
    caption: string;
    hashtags: string[];
    slide_texts: string[];
    image_prompts: string[];
  };

  if (!parsed.hook || !parsed.caption) {
    throw new ContentGenerationError("Missing hook or caption", rawText);
  }

  const slideTexts = normaliseArray(parsed.slide_texts, 9, "שקופית נוספת");
  const imagePrompts = normaliseArray(parsed.image_prompts, 9, config.imagePromptTemplate);
  const allHashtags = Array.from(
    new Set([...mailflow.hashtagsBase, ...(parsed.hashtags ?? [])])
  ).slice(0, 25);
  const ttsScript = [parsed.hook, ...slideTexts.slice(0, 2)].join("\n");

  return {
    hook: parsed.hook,
    caption: parsed.caption,
    hashtags: allHashtags,
    slide_texts: slideTexts,
    image_prompts: imagePrompts,
    tts_script: ttsScript,
    tokens_used: tokensUsed,
    pillar,
    post_type: postType,
  };
}

// ── Concept Preview ───────────────────────────────────────────────────────────

export interface PostConcept {
  hook: string;
  slide_titles: string[];           // 9 short titles (one per planned slide)
  first_image_description: string;  // English visual description for slide 1
  reference_tip: string;            // Hebrew advice on what photo to upload
  pillar: PillarKey;
  post_type: PostTypeKey;
  tokens_used: number;
}

/**
 * Generate a lightweight concept preview without running the full generation pipeline.
 * Returns hook, slide outline, and image direction in ~3-5 seconds at ~600 tokens.
 *
 * Used by the admin UI to show the user what will be generated before they confirm,
 * and to advise them what reference photo to upload for best results.
 *
 * CRON jobs never call this — they call generatePost directly.
 */
export async function generatePostConcept(
  pillar: PillarKey,
  postType: PostTypeKey = "carousel",
  research: ResearchCache | null = null
): Promise<PostConcept> {
  const config = getPillarConfig(pillar);
  const start = Date.now();

  // ── Build research context block (same as generatePost) ───────────────────
  let researchBlock = "";
  if (research) {
    const trendData = research.trend_data as Array<{ title: string; content: string }>;
    const hookData = research.hook_data as { hooks: string[]; insights: string[] };

    const topTrends = trendData
      .slice(0, 3)
      .map((t, i) => `${i + 1}. ${t.title}: ${t.content.slice(0, 100)}...`)
      .join("\n");

    const topHooks = hookData.hooks
      .slice(0, 3)
      .map((h, i) => `${i + 1}. ${h}`)
      .join("\n");

    researchBlock = `=== Recent Research ===\nTrends:\n${topTrends}\nHooks:\n${topHooks}\n===\n\n`;
  }

  // ── Build prompt — plaintext format avoids JSON token overhead ───────────
  // Hebrew tokenizes at ~2-3 tokens/char in Gemini, so JSON arrays of Hebrew
  // strings burn too many tokens. A labeled line format uses ~40% fewer tokens
  // and is impossible to truncate-break in a way that corrupts the whole output.
  const userPrompt = `${researchBlock}${config.geminiPrompt}

Post type: ${postType === "carousel" ? "carousel (9 slides)" : postType}

Return a short concept preview only — NOT a full post.

Reply in EXACTLY this format (one line per field, no extra text):
HOOK: <scroll-stopping Hebrew hook line, up to 12 words>
SLIDE1: <slide 1 Hebrew title, up to 5 words>
SLIDE2: <slide 2 Hebrew title, up to 5 words>
SLIDE3: <slide 3 Hebrew title, up to 5 words>
SLIDE4: <slide 4 Hebrew title, up to 5 words>
SLIDE5: <slide 5 Hebrew title, up to 5 words>
SLIDE6: <slide 6 Hebrew title, up to 5 words>
SLIDE7: <slide 7 Hebrew title, up to 5 words>
SLIDE8: <slide 8 Hebrew title, up to 5 words>
SLIDE9: <slide 9 Hebrew title, up to 5 words>
IMAGE: <English: 1 sentence describing the main visual style of the background photo>
TIP: <short Hebrew advice — what kind of reference photo to upload>`;

  let rawText = "";
  let tokensUsed = 0;

  try {
    const result = await callGemini(mailflow.systemPrompt, userPrompt, {
      maxOutputTokens: 1800,
      temperature: 0.8,
    });
    rawText = result.text;
    tokensUsed = result.tokensUsed;
  } catch (error) {
    await logGeneration(pillar, postType, "concept", "gemini-2.0-flash", 0, false, String(error), Date.now() - start);
    throw new ContentGenerationError(`Concept preview Gemini call failed: ${error}`, rawText);
  }

  // ── Parse labeled-line format ──────────────────────────────────────────────
  // Each field is on its own line: "LABEL: value"
  // Any missing lines fall back to defaults — partial output is still useful.
  function extractLine(label: string): string {
    const m = rawText.match(new RegExp(`^${label}:\\s*(.+)$`, "m"));
    return m?.[1]?.trim() ?? "";
  }

  const slideTitles: string[] = [];
  for (let i = 1; i <= 9; i++) {
    const title = extractLine(`SLIDE${i}`);
    slideTitles.push(title || `שקופית ${i}`);
  }

  const hook = extractLine("HOOK") || "תצוגה מקדימה";
  const imageDescription = extractLine("IMAGE") || config.imagePromptTemplate;
  const referenceTip = extractLine("TIP") || "העלה תמונה רלוונטית לנושא הפוסט";

  if (!hook || slideTitles.every(t => t.startsWith("שקופית "))) {
    await logGeneration(pillar, postType, "concept", "gemini-2.0-flash", tokensUsed, false, "No labeled lines found in response", Date.now() - start);
    throw new ContentGenerationError("Concept preview returned unexpected format", rawText);
  }

  await logGeneration(pillar, postType, "concept", "gemini-2.0-flash", tokensUsed, true, undefined, Date.now() - start);

  return {
    hook,
    slide_titles: slideTitles,
    first_image_description: imageDescription,
    reference_tip: referenceTip,
    pillar,
    post_type: postType,
    tokens_used: tokensUsed,
  };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function normaliseArray(arr: unknown[], targetLength: number, fallback: string): string[] {
  const result: string[] = Array.isArray(arr)
    ? arr.map((x) => String(x)).filter((x) => x.trim().length > 0)
    : [];

  while (result.length < targetLength) {
    result.push(fallback);
  }
  return result.slice(0, targetLength);
}

async function logGeneration(
  pillar: PillarKey,
  postType: PostTypeKey,
  stage: string,
  model: string,
  tokens: number,
  success: boolean,
  error?: string,
  durationMs?: number
) {
  try {
    await prisma.generationLog.create({
      data: {
        pillar,
        post_type: postType,
        stage,
        model_used: model,
        tokens_used: tokens,
        success,
        error_message: error,
        duration_ms: durationMs ?? 0,
      },
    });
  } catch {
    // Logging failure should never crash generation
  }
}

/**
 * Sanitize literal control characters inside JSON string values.
 * Gemini sometimes returns literal newlines/tabs inside "..." — this breaks JSON.parse.
 * Uses a character-by-character scan so escaped quotes don't confuse the parser.
 */
function sanitizeJsonLiterals(raw: string): string {
  let inString = false;
  let escaped = false;
  let result = "";

  for (const ch of raw) {
    if (escaped) {
      result += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      escaped = true;
      result += ch;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      result += ch;
      continue;
    }
    if (inString) {
      // Replace literal control chars with their escape sequences
      if (ch === "\n") { result += "\\n"; continue; }
      if (ch === "\r") { result += "\\r"; continue; }
      if (ch === "\t") { result += "\\t"; continue; }
    }
    result += ch;
  }
  return result;
}
