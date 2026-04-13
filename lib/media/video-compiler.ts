// lib/media/video-compiler.ts
// Compile carousel slide images + optional TTS audio into an MP4 reel
// using fluent-ffmpeg with the bundled ffmpeg-static binary.
//
// No disk writes outside of /tmp — serverless-safe for long-running Node.js contexts
// (Trigger.dev jobs, standalone Next.js server). Not suitable for Vercel Edge.

import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import ffmpeg from "fluent-ffmpeg";
import ffmpegPath from "ffmpeg-static";
import { uploadBuffer } from "@/lib/media/cloudinary";

// Configure fluent-ffmpeg to use the bundled static binary
if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
}

export interface CompiledReel {
  videoUrl: string;
}

/**
 * Download a remote image/audio URL into a Buffer.
 */
async function downloadToBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Failed to download ${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Wrap ffmpeg command in a Promise.
 */
function runFfmpeg(command: ffmpeg.FfmpegCommand): Promise<void> {
  return new Promise((resolve, reject) => {
    command
      .on("end", () => resolve())
      .on("error", (err: Error) => reject(err))
      .run();
  });
}

/**
 * Compile carousel slide images into a looping MP4 reel, optionally with a TTS audio track.
 *
 * Flow:
 *   1. Download each slide image from Cloudinary → /tmp/{session}/slide-NN.jpg
 *   2. Write an FFmpeg concat demuxer file
 *   3. Run FFmpeg: slideshow at 2.5s/slide, libx264, 720p output
 *   4. If audioUrl provided: download MP3 → re-run FFmpeg to mux audio
 *   5. Upload output.mp4 to Cloudinary → clean up /tmp/{session}
 *
 * @param slideImageUrls  Ordered Cloudinary slide image URLs
 * @param audioUrl        Optional Cloudinary TTS audio URL
 * @param pillar          Used to build the Cloudinary upload path
 */
export async function compileReelFromSlides(
  slideImageUrls: string[],
  audioUrl: string | null,
  pillar: string
): Promise<CompiledReel> {
  if (slideImageUrls.length === 0) {
    throw new Error("compileReelFromSlides: no slides provided");
  }

  const sessionId = randomUUID();
  const tmpDir = path.join("/tmp", `reel-${sessionId}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  try {
    // ── Step 1: Download all slide images ─────────────────────────────────
    console.log(`[video] Downloading ${slideImageUrls.length} slides to ${tmpDir}`);
    const slidePaths: string[] = [];

    for (let i = 0; i < slideImageUrls.length; i++) {
      const buf = await downloadToBuffer(slideImageUrls[i]);
      const filePath = path.join(tmpDir, `slide-${String(i + 1).padStart(2, "0")}.jpg`);
      fs.writeFileSync(filePath, buf);
      slidePaths.push(filePath);
    }

    // ── Step 2: Write concat demuxer file ─────────────────────────────────
    // Each slide shown for 2.5 seconds; last slide needs duration too
    const concatContent = slidePaths
      .map((p) => `file '${p.replace(/\\/g, "/")}'\nduration 2.5`)
      .join("\n") + `\nfile '${slidePaths[slidePaths.length - 1].replace(/\\/g, "/")}'`;

    const concatFile = path.join(tmpDir, "slides.txt");
    fs.writeFileSync(concatFile, concatContent);

    // ── Step 3: Generate video-only MP4 from slides ───────────────────────
    const videoOnlyPath = path.join(tmpDir, "video-only.mp4");
    console.log("[video] Running FFmpeg: slides → video-only.mp4");

    await runFfmpeg(
      ffmpeg()
        .input(concatFile)
        .inputOptions(["-f", "concat", "-safe", "0"])
        .videoCodec("libx264")
        .outputOptions([
          "-pix_fmt", "yuv420p",
          "-vf", "scale=720:900",   // 720×900 (4:5 portrait, divisible by 2)
          "-r", "30",
          "-movflags", "+faststart",
        ])
        .output(videoOnlyPath)
    );

    // ── Step 4: Mux audio if available ───────────────────────────────────
    let finalVideoPath = videoOnlyPath;

    if (audioUrl) {
      try {
        const audioBuf = await downloadToBuffer(audioUrl);
        const audioPath = path.join(tmpDir, "audio.mp3");
        fs.writeFileSync(audioPath, audioBuf);

        const withAudioPath = path.join(tmpDir, "reel.mp4");
        console.log("[video] Running FFmpeg: mux audio → reel.mp4");

        // Total slide duration: slideCount × 2.5s
        const totalDuration = slideImageUrls.length * 2.5;

        await runFfmpeg(
          ffmpeg()
            .input(videoOnlyPath)
            .input(audioPath)
            .videoCodec("copy")
            .audioCodec("aac")
            .outputOptions([
              "-shortest",               // trim to whichever track ends first
              `-t`, String(totalDuration),
              "-movflags", "+faststart",
            ])
            .output(withAudioPath)
        );

        finalVideoPath = withAudioPath;
      } catch (audioErr) {
        console.warn("[video] Audio mux failed (non-fatal), using video-only:", audioErr instanceof Error ? audioErr.message : audioErr);
      }
    }

    // ── Step 5: Upload to Cloudinary ──────────────────────────────────────
    const videoBuf = fs.readFileSync(finalVideoPath);
    const date = new Date().toISOString().split("T")[0];
    const filename = `reel-${Date.now()}`;

    console.log(`[video] Uploading ${Math.round(videoBuf.length / 1024)} KB to Cloudinary`);
    const videoUrl = await uploadBuffer(videoBuf, {
      folder: `mailflow/social/reels/${pillar}/${date}`,
      filename,
      resourceType: "video",
      format: "mp4",
    });

    console.log(`[video] Reel compiled successfully: ${videoUrl}`);
    return { videoUrl };
  } finally {
    // ── Cleanup /tmp ───────────────────────────────────────────────────────
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Non-fatal cleanup failure
    }
  }
}
