// lib/research/tavily.ts
// Trending topic research via Tavily Search API.
// Used in the daily research phase to ground content generation in real trends.

import axios from "axios";

const TAVILY_ENDPOINT = "https://api.tavily.com/search";

export interface TavilyResult {
  title: string;
  url: string;
  content: string;  // excerpt
  score: number;    // relevance 0-1
  published_date?: string;
}

/**
 * Search for trending topics using Tavily.
 * Returns empty array on failure — research is non-blocking.
 */
export async function searchTrending(
  query: string,
  options: {
    maxResults?: number;
    searchDepth?: "basic" | "advanced";
    days?: number;
  } = {}
): Promise<TavilyResult[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    console.warn("[tavily] TAVILY_API_KEY not set — skipping research");
    return [];
  }

  const { maxResults = 5, searchDepth = "advanced", days = 7 } = options;

  try {
    const response = await axios.post(
      TAVILY_ENDPOINT,
      {
        query,
        search_depth: searchDepth,
        max_results: maxResults,
        include_answer: false,
        days,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        timeout: 15_000,
      }
    );

    const results: TavilyResult[] = response.data?.results ?? [];
    return results.sort((a, b) => b.score - a.score);
  } catch (error) {
    console.error("[tavily] Search failed:", error instanceof Error ? error.message : error);
    return [];
  }
}
