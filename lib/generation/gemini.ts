// lib/generation/gemini.ts
// Gemini text generation wrapper.
// Model is read from GEMINI_MODEL env var — override it to match your AI Studio access.
// Default: gemini-2.0-flash-exp (works with standard Google AI Studio keys)

import axios from "axios";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Override via GEMINI_MODEL env var if needed.
// Common options:
//   gemini-2.0-flash-exp        ← default, works on most AI Studio keys
//   gemini-2.0-flash-001        ← stable release version
//   gemini-1.5-flash            ← older but widely available
//   gemini-2.5-flash-preview-*  ← if you see it in your AI Studio
function getModel(): string {
  return process.env.GEMINI_MODEL ?? "gemini-2.0-flash-exp";
}

export interface GeminiResponse {
  text: string;
  tokensUsed: number;
  model: string;
}

export class GeminiError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly rawResponse?: unknown
  ) {
    super(message);
    this.name = "GeminiError";
  }
}

/**
 * Call Gemini with a system prompt and user prompt.
 * Returns the generated text and token count.
 */
export async function callGemini(
  systemPrompt: string,
  userPrompt: string,
  options: {
    maxOutputTokens?: number;
    temperature?: number;
  } = {}
): Promise<GeminiResponse> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new GeminiError("GOOGLE_API_KEY environment variable not set");

  const model = getModel();
  const { maxOutputTokens = 2500, temperature = 0.8 } = options;
  const fullPrompt = `${systemPrompt}\n\n---\n\n${userPrompt}`;

  let response;
  try {
    response = await axios.post(
      `${GEMINI_BASE}/${model}:generateContent?key=${apiKey}`,
      {
        contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
        generationConfig: { maxOutputTokens, temperature },
      },
      {
        headers: { "Content-Type": "application/json" },
        timeout: 60_000,
      }
    );
  } catch (err) {
    if (axios.isAxiosError(err)) {
      const status = err.response?.status;
      const body = err.response?.data;

      if (status === 404) {
        throw new GeminiError(
          `Model "${model}" not found (404). ` +
          `Set GEMINI_MODEL in .env.local to a model available in your AI Studio. ` +
          `Try: gemini-1.5-flash, gemini-2.0-flash-001, or gemini-2.0-flash-exp`,
          404,
          body
        );
      }
      throw new GeminiError(
        `Gemini API error ${status}: ${JSON.stringify(body)}`,
        status,
        body
      );
    }
    throw err;
  }

  const candidate = response.data?.candidates?.[0];
  if (!candidate) {
    throw new GeminiError("Gemini returned no candidates", 200, response.data);
  }

  const text: string = candidate.content?.parts?.[0]?.text ?? "";
  if (!text) {
    throw new GeminiError("Gemini returned empty text", 200, response.data);
  }

  return {
    text,
    tokensUsed: response.data?.usageMetadata?.candidatesTokenCount ?? 0,
    model,
  };
}
