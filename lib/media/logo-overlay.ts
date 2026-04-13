// lib/media/logo-overlay.ts
// Composite the MailFlow logo onto a generated image buffer using Sharp.
// The logo is read from the local file system (LOGO_PATH env var or public/logo.png).
// Returns the original buffer unchanged if the logo file is not found.

import sharp from "sharp";
import path from "path";
import fs from "fs";
import { mailflow } from "@/lib/config/mailflow";

// Cache the resized logo buffer per width to avoid re-reading and re-resizing on every slide
const logoCache = new Map<number, Buffer>();

/**
 * Composite the business logo onto an image buffer.
 * The logo is resized to widthPercent% of the image width and placed at the configured corner.
 *
 * Returns the composited buffer. If the logo file does not exist, returns imageBuffer unchanged.
 */
export async function applyLogoOverlay(imageBuffer: Buffer): Promise<Buffer> {
  const logoPath = path.resolve(
    process.cwd(),
    mailflow.logo.path  // defaults to "public/logo.png"
  );

  if (!fs.existsSync(logoPath)) {
    // Logo not configured or not placed yet — skip silently
    return imageBuffer;
  }

  try {
    // Get image dimensions to size the logo proportionally
    const meta = await sharp(imageBuffer).metadata();
    const imageWidth = meta.width ?? 1080;
    const logoWidth = Math.round(imageWidth * (mailflow.logo.widthPercent / 100));

    // Resize the logo (cached by target width)
    let resizedLogo = logoCache.get(logoWidth);
    if (!resizedLogo) {
      const rawLogo = fs.readFileSync(logoPath);
      resizedLogo = await sharp(rawLogo)
        .resize(logoWidth, null, { fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer();
      logoCache.set(logoWidth, resizedLogo);
    }

    // Composite logo onto image at the configured gravity position
    return await sharp(imageBuffer)
      .composite([{
        input: resizedLogo,
        gravity: mailflow.logo.gravity,   // "southeast" | "southwest" | etc.
        blend: "over",
      }])
      .png()
      .toBuffer();
  } catch (err) {
    // Non-fatal — return original image if compositing fails
    console.warn("[logo] Overlay failed (non-fatal):", err instanceof Error ? err.message : err);
    return imageBuffer;
  }
}
