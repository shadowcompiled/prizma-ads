// lib/research/perplexity.ts
// Hook research — uses Perplexity Sonar if key is set, otherwise falls back to Gemini.
// Perplexity is fully OPTIONAL. If PERPLEXITY_API_KEY is not set, Gemini generates
// hooks using its own knowledge (no extra API or payment needed).

import axios from "axios";
import { callGemini } from "@/lib/generation/gemini";

const PERPLEXITY_ENDPOINT = "https://api.perplexity.ai/chat/completions";

export interface PerplexityHookResult {
  hooks: string[];      // 5-8 Hebrew hook formulas
  insights: string[];   // Key insights
  sources: string[];    // Citation URLs (empty when using Gemini fallback)
  rawContent: string;
}

const EMPTY_RESULT: PerplexityHookResult = {
  hooks: [],
  insights: [],
  sources: [],
  rawContent: "",
};

/**
 * Research best hooks for a content pillar.
 * Uses Perplexity Sonar if PERPLEXITY_API_KEY is set.
 * Falls back to Gemini automatically — no payment or extra key needed.
 */
export async function researchHooks(
  pillarLabel: string,
  hebrewQuery: string
): Promise<PerplexityHookResult> {
  if (process.env.PERPLEXITY_API_KEY) {
    const result = await tryPerplexity(pillarLabel, hebrewQuery);
    if (result.hooks.length > 0) return result;
  }

  // Gemini fallback — always available via GOOGLE_API_KEY
  console.log(`[hooks] Using Gemini for hook research (pillar: ${pillarLabel})`);
  return tryGeminiFallback(pillarLabel, hebrewQuery);
}

// ── Perplexity Sonar (optional, web-grounded) ─────────────────────────────────

async function tryPerplexity(
  pillarLabel: string,
  hebrewQuery: string
): Promise<PerplexityHookResult> {
  try {
    const response = await axios.post(
      PERPLEXITY_ENDPOINT,
      {
        model: "sonar",
        messages: [
          {
            role: "system",
            content:
              "אתה מומחה שיווק ברשתות חברתיות בישראל. עזור ליצור הוקים בעברית לפוסטים ב-Instagram. " +
              "החזר רשימה ממוספרת של 6 הוקים בעברית, ואחריהם 3 תובנות מרכזיות.",
          },
          {
            role: "user",
            content: `נושא: ${pillarLabel}\n\n${hebrewQuery}`,
          },
        ],
        return_citations: true,
        search_recency_filter: "week",
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 20_000,
      }
    );

    const rawContent: string = response.data?.choices?.[0]?.message?.content ?? "";
    const citations: string[] = response.data?.citations ?? [];

    const hookLines = rawContent
      .split("\n")
      .map((l: string) => l.trim())
      .filter((l: string) => /^\d+[\.\)]\s+/.test(l))
      .map((l: string) => l.replace(/^\d+[\.\)]\s+/, "").trim())
      .filter((l: string) => l.length > 10);

    const insightLines = rawContent
      .split("\n")
      .map((l: string) => l.trim())
      .filter(
        (l: string) =>
          l.length > 20 &&
          !/^\d+[\.\)]\s+/.test(l) &&
          !l.startsWith("#") &&
          !l.startsWith("*")
      )
      .slice(0, 3);

    return {
      hooks: hookLines.slice(0, 8),
      insights: insightLines,
      sources: citations.slice(0, 5),
      rawContent,
    };
  } catch (error) {
    console.error("[perplexity] Failed:", error instanceof Error ? error.message : error);
    return EMPTY_RESULT;
  }
}

// ── Gemini fallback (free, uses existing GOOGLE_API_KEY) ─────────────────────

async function tryGeminiFallback(
  pillarLabel: string,
  hebrewQuery: string
): Promise<PerplexityHookResult> {
  try {
    const systemPrompt =
      "אתה מומחה שיווק ברשתות חברתיות בישראל עם ניסיון רב בכתיבת תוכן ויראלי ב-Instagram ו-Facebook. " +
      "תפקידך לייצר הוקים (שורות פתיחה) שעוצרים גלילה ומושכים קהל ישראלי לעסקים קטנים ובינוניים.";

    const userPrompt =
      `נושא: ${pillarLabel}\n${hebrewQuery}\n\n` +
      `צור רשימה ממוספרת של בדיוק 7 הוקים בעברית לפוסטים ב-Instagram.\n` +
      `כל הוק — שורה אחת, עד 15 מילים, עוצר-גלילה.\n` +
      `השתמש בגישות שונות: שאלה מפתיעה, עובדה מפתיעה, אתגר, הבטחה, כאב, נתון מספרי.\n` +
      `לאחר הרשימה: כתוב 2-3 תובנות קצרות על מה שעובד לקהל הישראלי בנושא זה.\n\n` +
      `פורמט: רשימה ממוספרת בלבד, ללא כותרות נוספות.`;

    const { text } = await callGemini(systemPrompt, userPrompt, {
      maxOutputTokens: 800,
      temperature: 0.9,
    });

    const hookLines = text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => /^\d+[\.\)]\s+/.test(l))
      .map((l) => l.replace(/^\d+[\.\)]\s+/, "").trim())
      .filter((l) => l.length > 5);

    const insightLines = text
      .split("\n")
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length > 20 &&
          !/^\d+[\.\)]\s+/.test(l) &&
          !l.startsWith("#") &&
          !l.startsWith("*") &&
          !l.startsWith("-")
      )
      .slice(0, 3);

    return {
      hooks: hookLines.slice(0, 7),
      insights: insightLines,
      sources: [],
      rawContent: text,
    };
  } catch (error) {
    console.error("[hooks/gemini] Fallback failed:", error instanceof Error ? error.message : error);
    return EMPTY_RESULT;
  }
}
