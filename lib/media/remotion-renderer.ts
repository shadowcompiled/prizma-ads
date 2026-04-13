// lib/media/remotion-renderer.ts
// Server-side Remotion render pipeline.
//
// Replaces the FFmpeg-based video-compiler.ts for reel generation.
// Uses @remotion/renderer (headless Chromium) to render React-based
// carousel compositions with proper Hebrew RTL, Heebo font, and
// smooth spring animations.
//
// Bundle is created once and cached on disk to avoid rebuilding
// on every render call (first render ~15s, subsequent renders ~5s).
//
// Requirements:
//   - Chrome/Chromium installed (auto-detected by Remotion)
//   - On Linux servers: apt-get install -y chromium-browser fonts-noto fonts-noto-cjk
//   - On Windows: standard Chrome install is detected automatically

import path from "path";
import fs from "fs";
import os from "os";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { uploadBuffer } from "@/lib/media/cloudinary";
import type { CarouselVideoProps } from "@/remotion/CarouselVideo";
import type { WordTiming } from "@/lib/generation/voice-generator";

// ── Bundle cache ───────────────────────────────────────────────────────────────
// Cache the bundle path across requests (process lifetime).
// Re-bundle only if REMOTION_FORCE_REBUNDLE=true.
let _bundlePath: string | null = null;

async function getBundle(): Promise<string> {
  if (_bundlePath && fs.existsSync(_bundlePath)) {
    return _bundlePath;
  }

  console.log("[remotion] Building Remotion bundle (first render — ~15s)...");
  const start = Date.now();

  _bundlePath = await bundle({
    entryPoint: path.resolve(process.cwd(), "remotion/Root.tsx"),
    // Use esbuild — faster than webpack for this use case
    webpackOverride: (config) => config,
  });

  console.log(`[remotion] Bundle ready in ${Date.now() - start}ms → ${_bundlePath}`);
  return _bundlePath;
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface RemotionReelInput {
  slides: Array<{
    imageUrl: string;   // Cloudinary slide image URL
    text: string;       // Hebrew slide text
  }>;
  audioUrl?: string;        // Optional Cloudinary TTS MP3 URL
  pillar: string;           // Used for Cloudinary folder path
  wordTimings?: WordTiming[]; // Per-word timing for karaoke subtitles
}

export interface RemotionReelOutput {
  videoUrl: string;     // Cloudinary CDN URL of the rendered MP4
  durationSec: number;
}

/**
 * Render a Hebrew carousel video via Remotion and upload to Cloudinary.
 *
 * @param input - slide images, texts, and optional audio
 * @returns Cloudinary video URL
 */
export async function renderCarouselReel(
  input: RemotionReelInput
): Promise<RemotionReelOutput> {
  if (input.slides.length === 0) {
    throw new Error("[remotion] No slides provided");
  }

  const start = Date.now();
  const sessionId = `reel-${Date.now()}`;
  const outPath = path.join(os.tmpdir(), `${sessionId}.mp4`);

  console.log(`[remotion] Rendering ${input.slides.length} slides → ${outPath}`);

  try {
    // ── 1. Get (or build) bundle ──────────────────────────────────────────
    const bundlePath = await getBundle();

    // ── 2. Build inputProps ───────────────────────────────────────────────
    const inputProps: CarouselVideoProps = {
      slides: input.slides,
      audioUrl: input.audioUrl,
      wordTimings: input.wordTimings ?? [],
    };

    // ── 3. Select composition (durationInFrames auto-computed by calculateMetadata) ──
    const composition = await selectComposition({
      serveUrl: bundlePath,
      id: "CarouselVideo",
      inputProps: inputProps as unknown as Record<string, unknown>,
    });

    // ── 4. Render to MP4 ──────────────────────────────────────────────────
    await renderMedia({
      composition,
      serveUrl: bundlePath,
      codec: "h264",
      outputLocation: outPath,
      inputProps: inputProps as unknown as Record<string, unknown>,
      // Quality: CRF 23 is visually lossless for social media
      crf: 23,
      // Portrait 1080×1350 — set by composition, not overridden here
      onProgress: ({ progress }) => {
        const pct = Math.round(progress * 100);
        if (pct % 20 === 0) {
          console.log(`[remotion] Render progress: ${pct}%`);
        }
      },
    });

    // ── 5. Upload to Cloudinary ───────────────────────────────────────────
    const videoBuf = fs.readFileSync(outPath);
    const date = new Date().toISOString().split("T")[0];

    console.log(
      `[remotion] Uploading ${Math.round(videoBuf.length / 1024)} KB to Cloudinary`
    );

    const videoUrl = await uploadBuffer(videoBuf, {
      folder: `mailflow/social/reels/${input.pillar}/${date}`,
      filename: `reel-${Date.now()}`,
      resourceType: "video",
      format: "mp4",
    });

    // ── Calculate duration ────────────────────────────────────────────────
    const { totalFrames } = await import("@/remotion/CarouselVideo");
    const durationSec = totalFrames(input.slides.length) / 30;

    console.log(
      `[remotion] ✓ Reel complete — ${durationSec.toFixed(1)}s, rendered in ${(Date.now() - start) / 1000}s`
    );

    return { videoUrl, durationSec };
  } finally {
    // Clean up temp file
    try {
      if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
    } catch {
      // non-fatal
    }
  }
}
