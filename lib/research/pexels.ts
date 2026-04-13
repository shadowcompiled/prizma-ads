// lib/research/pexels.ts
// Search Pexels for a portrait reference photo matching the given query.
// Used as a fallback when the user does not upload a reference photo.
//
// Requires PEXELS_API_KEY env var (free at pexels.com/api).
// If not set, returns null — generation continues without a reference.

/**
 * Fetch the first portrait-orientation result from Pexels for the given query.
 * Returns the large2x image URL (1880px) — ideal as img2img input for 4:5 slides.
 * Returns null if the API key is missing, the request fails, or no results found.
 */
export async function fetchPexelsReference(query: string): Promise<string | null> {
  const apiKey = process.env.PEXELS_API_KEY;
  if (!apiKey) return null;

  try {
    // Truncate query to avoid overly long URLs
    const encoded = encodeURIComponent(query.slice(0, 100));
    const res = await fetch(
      `https://api.pexels.com/v1/search?query=${encoded}&per_page=1&orientation=portrait`,
      {
        headers: { Authorization: apiKey },
        signal: AbortSignal.timeout(8_000),
      }
    );

    if (!res.ok) {
      console.warn(`[pexels] Request failed: ${res.status}`);
      return null;
    }

    const data = await res.json() as {
      photos: Array<{ src: { large2x: string } }>;
    };

    const url = data.photos?.[0]?.src?.large2x ?? null;
    if (url) {
      console.log(`[pexels] Found reference photo for query: "${query.slice(0, 60)}..."`);
    }
    return url;
  } catch (err) {
    // Non-fatal — generation continues without a Pexels reference
    console.warn("[pexels] Fetch error (non-fatal):", err instanceof Error ? err.message : err);
    return null;
  }
}
