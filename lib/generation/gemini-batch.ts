// lib/generation/gemini-batch.ts
// Gemini Async Batch API — 50% cost reduction vs per-request generation.
//
// How it works:
//   1. POST /v1beta/batches  → creates a job, returns a job name
//   2. GET  /v1beta/{name}   → poll until state = JOB_STATE_SUCCEEDED
//   3. Inline responses embedded in the final GET response
//
// Suitable for CRON jobs (4am daily run) — NOT for interactive generation.
// For interactive generation keep using callGemini() (synchronous, immediate).
//
// Auth note: uses x-goog-api-key header (query-param `?key=` is not supported
// by the Batch API endpoint).

import axios from "axios";

const GEMINI_BATCH_BASE = "https://generativelanguage.googleapis.com/v1beta";

export interface BatchTextRequest {
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens?: number;
  temperature?: number;
}

export interface BatchTextResult {
  text: string;
  tokensUsed: number;
  error?: string;        // set when this individual request failed inside the batch
}

// ── Internal types matching the Gemini Batch REST API ────────────────────────

interface GeminiBatchRequest {
  contents: Array<{ role: string; parts: Array<{ text: string }> }>;
  generationConfig: { maxOutputTokens: number; temperature: number };
}

interface GeminiBatchJob {
  name: string;   // e.g. "batches/abc123"
  state: BatchState;
  responses?: GeminiResponseItem[];
  // present on terminal states
  createTime?: string;
  updateTime?: string;
  error?: { code: number; message: string };
}

type BatchState =
  | "JOB_STATE_PENDING"
  | "JOB_STATE_RUNNING"
  | "JOB_STATE_SUCCEEDED"
  | "JOB_STATE_FAILED"
  | "JOB_STATE_CANCELLED"
  | "JOB_STATE_EXPIRED";

interface GeminiResponseItem {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    finishReason?: string;
  }>;
  usageMetadata?: { candidatesTokenCount?: number; totalTokenCount?: number };
  // error present when this individual request failed
  error?: { code: number; message: string };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Submit multiple text generation requests as a single async batch job.
 * Returns once all results are available (polls every 20s, up to maxWaitMs).
 *
 * Throws if the batch job fails or the wait times out.
 * Individual request errors are returned inside BatchTextResult.error (not thrown).
 */
export async function callGeminiBatch(
  requests: BatchTextRequest[],
  opts: {
    model?: string;
    maxWaitMs?: number;   // default 30 minutes
    pollIntervalMs?: number;  // default 20 seconds
  } = {}
): Promise<BatchTextResult[]> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error("GOOGLE_API_KEY not set");

  const model = opts.model ?? (process.env.GEMINI_MODEL ?? "gemini-2.0-flash-exp");
  const maxWaitMs = opts.maxWaitMs ?? 30 * 60 * 1000;       // 30 min
  const pollIntervalMs = opts.pollIntervalMs ?? 20 * 1000;  // 20 s

  // ── Build request array ───────────────────────────────────────────────────
  const batchRequests: GeminiBatchRequest[] = requests.map((r) => ({
    contents: [
      {
        role: "user",
        parts: [{ text: `${r.systemPrompt}\n\n---\n\n${r.userPrompt}` }],
      },
    ],
    generationConfig: {
      maxOutputTokens: r.maxOutputTokens ?? 8000,
      temperature: r.temperature ?? 0.85,
    },
  }));

  // ── Create batch job ──────────────────────────────────────────────────────
  let jobName: string;
  try {
    const res = await axios.post<GeminiBatchJob>(
      `${GEMINI_BATCH_BASE}/batches`,
      {
        model: `models/${model}`,
        requests: batchRequests,
      },
      {
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        timeout: 30_000,
      }
    );
    jobName = res.data.name;
    console.log(`[batch] Job created: ${jobName} (${requests.length} requests, model: ${model})`);
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    const body = axios.isAxiosError(err) ? JSON.stringify(err.response?.data) : String(err);
    throw new Error(`[batch] Failed to create batch job (HTTP ${status}): ${body}`);
  }

  // ── Poll until terminal state ─────────────────────────────────────────────
  const deadline = Date.now() + maxWaitMs;

  while (Date.now() < deadline) {
    await sleep(pollIntervalMs);

    let job: GeminiBatchJob;
    try {
      const res = await axios.get<GeminiBatchJob>(
        `${GEMINI_BATCH_BASE}/${jobName}`,
        {
          headers: { "x-goog-api-key": apiKey },
          timeout: 15_000,
        }
      );
      job = res.data;
    } catch (err) {
      console.warn(`[batch] Poll error (will retry):`, err instanceof Error ? err.message : err);
      continue;
    }

    const { state } = job;
    console.log(`[batch] ${jobName} → ${state}`);

    if (state === "JOB_STATE_SUCCEEDED") {
      return extractResults(job.responses ?? [], requests.length);
    }

    if (state === "JOB_STATE_FAILED") {
      throw new Error(`[batch] Job failed: ${job.error?.message ?? "unknown error"}`);
    }

    if (state === "JOB_STATE_CANCELLED" || state === "JOB_STATE_EXPIRED") {
      throw new Error(`[batch] Job ended with state: ${state}`);
    }

    // JOB_STATE_PENDING / JOB_STATE_RUNNING → keep polling
  }

  throw new Error(`[batch] Timed out after ${maxWaitMs / 60_000} minutes waiting for ${jobName}`);
}

// ── Internal helpers ──────────────────────────────────────────────────────────

function extractResults(
  responses: GeminiResponseItem[],
  expectedCount: number
): BatchTextResult[] {
  const results: BatchTextResult[] = [];

  for (let i = 0; i < expectedCount; i++) {
    const item = responses[i];

    if (!item) {
      results.push({ text: "", tokensUsed: 0, error: "Missing response in batch output" });
      continue;
    }

    if (item.error) {
      results.push({
        text: "",
        tokensUsed: 0,
        error: `Request ${i} failed: ${item.error.message}`,
      });
      continue;
    }

    const text = item.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const tokensUsed = item.usageMetadata?.candidatesTokenCount ?? 0;

    results.push({ text, tokensUsed });
  }

  return results;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
