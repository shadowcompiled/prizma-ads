// lib/research/competitors.ts
// Searches Tavily for what Israeli competitors are posting on social media.
// Returns insights that content-generator.ts injects into Gemini so MailFlow's
// content always takes a different angle from competitor messaging.
//
// Runs fresh before every interactive generation (admin UI "Generate" button)
// AND once per daily CRON cycle. Results are cached in memory for 4 hours so
// rapid successive generations don't re-hit Tavily every time.
//
// Returns [] on any failure — never throws.

import axios from "axios";

const TAVILY_ENDPOINT = "https://api.tavily.com/search";

// ── In-memory cache (process lifetime, 4-hour TTL) ────────────────────────────
const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
let _cache: { insights: string[]; fetchedAt: number } | null = null;

const COMPETITORS = [
  {
    name: "Wix",
    query: "Wix Israel landing page Instagram social media content strategy 2025 2026",
  },
  {
    name: "Elementor",
    query: "Elementor Israel WordPress website builder marketing content Instagram 2025 2026",
  },
  {
    name: "GetResponse",
    query: "GetResponse email marketing Israel small business campaign social media 2025 2026",
  },
  {
    name: "Mailchimp",
    query: "Mailchimp Israel email marketing strategy SMB Instagram Facebook 2025 2026",
  },
];

/**
 * Fetch fresh competitor insights — or return cached results if < 4h old.
 * Pass force=true to bypass cache (e.g. manual research trigger).
 *
 * Insights are prefixed with "🏢 {Name}: " so content-generator.ts can
 * filter them out for the "Competitor insights" section of the prompt.
 */
export async function researchCompetitors(force = false): Promise<string[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    console.warn("[competitors] TAVILY_API_KEY not set — skipping competitor research");
    return [];
  }

  // Return cached results if still fresh
  if (!force && _cache && Date.now() - _cache.fetchedAt < CACHE_TTL_MS) {
    const ageMin = Math.round((Date.now() - _cache.fetchedAt) / 60_000);
    console.log(`[competitors] Cache hit (${ageMin}min old) — ${_cache.insights.length} insights`);
    return _cache.insights;
  }

  console.log("[competitors] Fetching fresh competitor research from Tavily...");
  const startedAt = Date.now();
  const insights: string[] = [];

  for (const competitor of COMPETITORS) {
    try {
      const response = await axios.post(
        TAVILY_ENDPOINT,
        {
          query: competitor.query,
          search_depth: "advanced",   // deeper search for richer snippets
          max_results: 2,
          include_answer: true,       // Tavily synthesized answer = more useful than raw snippet
          days: 14,                   // last 2 weeks = current trends
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          timeout: 12_000,
        }
      );

      // Prefer the synthesized answer if present; fall back to first result snippet
      const answer = response.data?.answer as string | undefined;
      const results = response.data?.results ?? [];
      const raw = answer || (results[0]?.content as string | undefined);

      if (raw) {
        const snippet = raw.slice(0, 150).replace(/\n/g, " ").trim();
        insights.push(`🏢 ${competitor.name}: ${snippet}`);
      }
    } catch (err) {
      console.warn(
        `[competitors] ${competitor.name} search failed (non-fatal):`,
        err instanceof Error ? err.message : err
      );
    }

    // Throttle between Tavily calls
    await sleep(300);
  }

  // Update cache
  _cache = { insights, fetchedAt: Date.now() };

  console.log(
    `[competitors] ✓ ${insights.length} insights fetched in ${Date.now() - startedAt}ms`
  );
  return insights;
}

/**
 * Invalidate the in-memory cache (call after CRON research to ensure
 * next interactive generation gets fresh data).
 */
export function invalidateCompetitorCache(): void {
  _cache = null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
