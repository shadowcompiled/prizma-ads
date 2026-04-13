// lib/generation/image-generator.ts
// Generate 1080x1350 images via Google AI Studio Nano Banana models.
//
// Set IMAGE_GEN_MODEL in .env.local to your Nano Banana model ID.
// To find the model ID: AI Studio → pick the Nano Banana model → "<> Get code" → copy "model:"
//
// Provider chain:
//   1. IMAGE_GEN_MODEL (your Nano Banana model — flash or pro)
//   2. Imagen 3.5 fallback (imagen-3.5-generate-001)
//   3. Replicate SDXL last resort (needs REPLICATE_API_TOKEN)
//
// Img2Img: pass referenceImageUrl to influence the visual style via Gemini multimodal input.
// Logo: Sharp composites the logo onto the image buffer before uploading to Cloudinary.

import axios from "axios";
import Replicate from "replicate";
import { uploadBuffer } from "@/lib/media/cloudinary";
import { fetchPexelsReference } from "@/lib/research/pexels";
import { applyLogoOverlay } from "@/lib/media/logo-overlay";
import { upscaleBuffer } from "@/lib/media/upscaler";
import { applySlideText } from "@/lib/media/text-overlay";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

// Read from env — user sets this to their Nano Banana model ID
// Examples: "gemini-3.1-flash-image-preview", "gemini-3.0-pro-image-preview"
function getImageModel(): string {
  return process.env.IMAGE_GEN_MODEL ?? "gemini-2.0-flash-exp-image-generation";
}

export interface GeneratedImage {
  cloudinaryUrl: string;
  provider: string;
  prompt: string;
}

export class ImageGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageGenerationError";
  }
}

/** Shared pipeline: upscale → text → logo → upload */
async function processAndUpload(
  rawBuffer: Buffer,
  slideText: string | undefined,
  folder: string,
  filename: string,
  provider: string,
  prompt: string
): Promise<GeneratedImage> {
  let buf = await upscaleBuffer(rawBuffer, 1080, 1350);
  buf = await applySlideText(buf, slideText ?? "");
  buf = await applyLogoOverlay(buf);
  const cloudinaryUrl = await uploadBuffer(buf, {
    folder, filename, resourceType: "image", format: "png",
  });
  return { cloudinaryUrl, provider, prompt };
}

export async function generateAndUploadImage(
  prompt: string,
  pillar: string,
  slideIndex: number,
  date: string,
  referenceImageUrl?: string,  // Optional: user-uploaded or Pexels reference for img2img
  slideText?: string           // Optional: Hebrew text to burn into the image
): Promise<GeneratedImage> {
  const folder = `mailflow/social/${pillar}/${date}`;
  const filename = `slide-${String(slideIndex).padStart(2, "0")}`;
  const model = getImageModel();

  // ── Resolve reference photo: explicit > Pexels auto-search > none ─────────
  let resolvedRef = referenceImageUrl ?? null;
  if (!resolvedRef) {
    resolvedRef = await fetchPexelsReference(prompt);
    if (resolvedRef) {
      console.log(`[image] Slide ${slideIndex}: auto-fetched Pexels reference`);
    }
  } else {
    console.log(`[image] Slide ${slideIndex}: using provided reference photo`);
  }

  // ── 1. Nano Banana / configured Gemini image model ────────────────────────
  const nanoBananaBuffer = await tryGeminiImageModel(prompt, model, resolvedRef ?? undefined);
  if (nanoBananaBuffer) {
    return processAndUpload(nanoBananaBuffer, slideText, folder, filename, model, prompt);
  }

  // ── 2. Imagen 3.5 fallback ────────────────────────────────────────────────
  console.warn(`[image] ${model} failed for slide ${slideIndex}, trying Imagen 3.5`);
  const imagenBuffer = await tryImagen35(prompt);
  if (imagenBuffer) {
    return processAndUpload(imagenBuffer, slideText, folder, filename, "imagen-3.5", prompt);
  }

  // ── 3. Replicate SDXL (optional last resort) ──────────────────────────────
  console.warn(`[image] Imagen 3.5 failed for slide ${slideIndex}, trying Replicate`);
  const replicateUrl = await tryReplicate(prompt);
  if (replicateUrl) {
    const replicateRes = await fetch(replicateUrl, { signal: AbortSignal.timeout(30_000) });
    if (replicateRes.ok) {
      const repBuffer = Buffer.from(await replicateRes.arrayBuffer());
      return processAndUpload(repBuffer, slideText, folder, filename, "replicate-sdxl", prompt);
    }
  }

  throw new ImageGenerationError(
    `All image providers failed for slide ${slideIndex}. ` +
    `Check IMAGE_GEN_MODEL="${model}" is correct in your .env.local`
  );
}

export async function generateCarouselImages(
  imagePrompts: string[],
  pillar: string,
  referenceImageUrl?: string,  // Optional: shared reference for all slides
  slideTexts?: string[]        // Optional: Hebrew text to burn into each slide
): Promise<GeneratedImage[]> {
  const date = new Date().toISOString().split("T")[0];

  // ── Parallel mode: configurable concurrency (default: 3 at a time) ────────
  // Set USE_PARALLEL_IMAGES=true to enable. Reduces time from ~9min to ~3min.
  // Note: parallel does not reduce API cost — use USE_GEMINI_BATCH for that.
  const useParallel = process.env.USE_PARALLEL_IMAGES === "true";
  const concurrency = Math.max(1, parseInt(process.env.IMAGE_CONCURRENCY ?? "3", 10));

  if (useParallel && concurrency > 1) {
    console.log(`[image] Parallel mode: concurrency=${concurrency} for ${imagePrompts.length} slides`);
    return generateCarouselParallel(imagePrompts, pillar, date, referenceImageUrl, slideTexts, concurrency);
  }

  // ── Sequential mode (default) ─────────────────────────────────────────────
  const results: GeneratedImage[] = [];

  for (let i = 0; i < imagePrompts.length; i++) {
    let succeeded = false;
    try {
      const image = await generateAndUploadImage(
        imagePrompts[i], pillar, i + 1, date, referenceImageUrl, slideTexts?.[i]
      );
      results.push(image);
      console.log(`[image] Slide ${i + 1}/${imagePrompts.length} ✓ — ${image.provider}`);
      succeeded = true;
    } catch (error) {
      console.error(`[image] Slide ${i + 1} failed:`, error);
    }
    if (i < imagePrompts.length - 1) {
      // After a failure give the API a longer breather; normal gap is 1s
      await sleep(succeeded ? 1000 : 5000);
    }
  }

  return results;
}

/**
 * Generate carousel slides in parallel with a concurrency cap.
 * Runs `concurrency` slides simultaneously, then the next batch, etc.
 * Much faster than sequential (3× at concurrency=3), same cost.
 */
async function generateCarouselParallel(
  imagePrompts: string[],
  pillar: string,
  date: string,
  referenceImageUrl: string | undefined,
  slideTexts: string[] | undefined,
  concurrency: number
): Promise<GeneratedImage[]> {
  const ordered: Array<GeneratedImage | null> = new Array(imagePrompts.length).fill(null);

  // Process in chunks of `concurrency`
  for (let offset = 0; offset < imagePrompts.length; offset += concurrency) {
    const chunk = imagePrompts.slice(offset, offset + concurrency);

    const settled = await Promise.allSettled(
      chunk.map((prompt, j) => {
        const slideIndex = offset + j;
        return generateAndUploadImage(
          prompt, pillar, slideIndex + 1, date,
          referenceImageUrl, slideTexts?.[slideIndex]
        );
      })
    );

    let chunkHadFailure = false;
    for (let j = 0; j < settled.length; j++) {
      const result = settled[j];
      const slideIndex = offset + j;
      if (result.status === "fulfilled") {
        ordered[slideIndex] = result.value;
        console.log(`[image] Slide ${slideIndex + 1}/${imagePrompts.length} ✓ — ${result.value.provider}`);
      } else {
        console.error(`[image] Slide ${slideIndex + 1} failed:`, result.reason);
        chunkHadFailure = true;
      }
    }

    // Brief pause between chunks — longer after a failure to let API recover
    if (offset + concurrency < imagePrompts.length) {
      await sleep(chunkHadFailure ? 5000 : 1500);
    }
  }

  return ordered.filter((img): img is GeneratedImage => img !== null);
}

// ── Nano Banana / Gemini image model (generateContent endpoint) ───────────────
// Supports img2img: pass referenceImageUrl to include the image as inlineData
// before the text prompt. Gemini uses it as visual context for generation.

async function tryGeminiImageModel(
  prompt: string,
  model: string,
  referenceImageUrl?: string
): Promise<Buffer | null> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return null;

  // ── Build parts array ─────────────────────────────────────────────────────
  const parts: Array<{
    text?: string;
    inlineData?: { mimeType: string; data: string };
  }> = [];

  if (referenceImageUrl) {
    try {
      const refRes = await fetch(referenceImageUrl, {
        signal: AbortSignal.timeout(15_000),
      });
      if (refRes.ok) {
        const refBuf = await refRes.arrayBuffer();
        const contentType = refRes.headers.get("content-type") ?? "image/jpeg";
        const mimeType = contentType.split(";")[0].trim();
        parts.push({ inlineData: { mimeType, data: Buffer.from(refBuf).toString("base64") } });
        console.log(`[image] Included reference image (${mimeType}) for img2img`);
      } else {
        console.warn(`[image] Could not fetch reference image (${refRes.status}) — continuing text-only`);
      }
    } catch (refErr) {
      console.warn("[image] Reference image fetch error (non-fatal):", refErr instanceof Error ? refErr.message : refErr);
    }
  }

  parts.push({ text: prompt });

  // ── Single attempt helper ─────────────────────────────────────────────────
  async function attempt(): Promise<Buffer | null> {
    const response = await axios.post(
      `${GEMINI_BASE}/models/${model}:generateContent?key=${apiKey}`,
      {
        contents: [{ parts }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      },
      { headers: { "Content-Type": "application/json" }, timeout: 120_000 }
    );

    const responseParts: Array<{
      text?: string;
      inlineData?: { mimeType: string; data: string };
    }> = response.data?.candidates?.[0]?.content?.parts ?? [];

    const imagePart = responseParts.find((p) => p.inlineData?.data);
    if (!imagePart?.inlineData?.data) {
      console.warn(`[image] ${model} returned no image data`);
      return null;
    }
    return Buffer.from(imagePart.inlineData.data, "base64");
  }

  // ── Try once; retry once on timeout ──────────────────────────────────────
  try {
    return await attempt();
  } catch (firstErr) {
    const isTimeout = axios.isAxiosError(firstErr) && firstErr.code === "ECONNABORTED";
    const status = axios.isAxiosError(firstErr) ? firstErr.response?.status : undefined;

    if (isTimeout) {
      console.warn(`[image] ${model} timeout — retrying in 8s`);
      await sleep(8_000);
      try {
        return await attempt();
      } catch (retryErr) {
        console.error(`[image] ${model} retry also failed:`,
          retryErr instanceof Error ? retryErr.message : retryErr);
        return null;
      }
    }

    if (status === 404) {
      console.error(
        `[image] Model "${model}" not found (404). ` +
        `Open AI Studio → pick your Nano Banana model → "<> Get code" → copy the model ID → set IMAGE_GEN_MODEL in .env.local`
      );
    } else {
      console.error(`[image] ${model} error (${status ?? "network"}):`,
        firstErr instanceof Error ? firstErr.message : firstErr);
    }
    return null;
  }
}

// ── Imagen 3.5 fallback ───────────────────────────────────────────────────────
// Try 002 first (current), then 001 (older alias)

async function tryImagen35(prompt: string): Promise<Buffer | null> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return null;

  const candidates = ["imagen-3.5-generate-002", "imagen-3.5-generate-001"];

  for (const modelName of candidates) {
    try {
      const response = await axios.post(
        `${GEMINI_BASE}/models/${modelName}:predict?key=${apiKey}`,
        {
          instances: [{ prompt }],
          parameters: {
            sampleCount: 1,
            aspectRatio: "4:5",
            safetyFilterLevel: "block_some",
            personGeneration: "allow_adult",
          },
        },
        { headers: { "Content-Type": "application/json" }, timeout: 90_000 }
      );

      const b64 = response.data?.predictions?.[0]?.bytesBase64Encoded;
      if (b64) {
        console.log(`[image] Imagen fallback succeeded with ${modelName}`);
        return Buffer.from(b64, "base64");
      }
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 404) {
        // Model not available under this key — try next candidate
        continue;
      }
      console.error(`[image] Imagen ${modelName} error (${status ?? "network"}):`,
        error instanceof Error ? error.message : error);
      return null;
    }
  }

  console.error("[image] Imagen 3.5 — neither 002 nor 001 available for this API key");
  return null;
}

// ── Replicate SDXL (optional last resort) ────────────────────────────────────

async function tryReplicate(prompt: string): Promise<string | null> {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) return null;

  try {
    const replicate = new Replicate({ auth: token });
    const output = await replicate.run(
      "stability-ai/sdxl:7762fd07cf82c948538e41f63f77d685e02b063e37291fae338ef57cf7d856e" as `${string}/${string}:${string}`,
      {
        input: {
          prompt: `${prompt}, high quality, 4K, professional photography`,
          negative_prompt: "blurry, low quality, distorted, watermark, text overlay",
          width: 1080, height: 1350, num_outputs: 1,
          guidance_scale: 7.5, num_inference_steps: 40,
        },
      }
    );
    return (output as string[])?.[0] ?? null;
  } catch (error) {
    console.error("[image] Replicate error:", error instanceof Error ? error.message : error);
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
