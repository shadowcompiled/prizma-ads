// lib/media/upscaler.ts
// Calls the Python RealESRGAN service (C:\Users\oser1\PycharmProjects\PythonProject\api.py)
// to 4× upscale an image buffer, then resizes back to targetWidth×targetHeight using Sharp.
//
// Setup:
//   1. Start the Python server: uvicorn api:app --reload  (in PycharmProjects\PythonProject)
//   2. Set UPSCALER_URL=http://localhost:8000 in .env.local
//
// If UPSCALER_URL is not set or the server is unreachable, falls back silently to
// Sharp lanczos resize — generation continues without AI upscaling.

import sharp from "sharp";

export async function upscaleBuffer(
  buffer: Buffer,
  targetWidth: number,
  targetHeight: number
): Promise<Buffer> {
  const baseUrl = process.env.UPSCALER_URL?.trim();

  if (!baseUrl) {
    // No upscaler configured — simple Sharp resize to target dimensions
    return sharp(buffer)
      .resize(targetWidth, targetHeight, { fit: "fill", kernel: "lanczos3" })
      .png()
      .toBuffer();
  }

  try {
    // 1. Downsample to 540×675 first — reduces payload by 4× while keeping 4:5 ratio
    const smallBuffer = await sharp(buffer)
      .resize(540, 675, { fit: "fill", kernel: "lanczos3" })
      .png()
      .toBuffer();

    const inputB64 = smallBuffer.toString("base64");

    // 2. Call Python upscaler
    const res = await fetch(`${baseUrl}/upscale`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_b64: inputB64 }),
      signal: AbortSignal.timeout(90_000),
    });

    if (!res.ok) {
      throw new Error(`Upscaler returned HTTP ${res.status}`);
    }

    const json = await res.json() as { image_b64: string; width: number; height: number };
    const upscaledBuffer = Buffer.from(json.image_b64, "base64");

    console.log(`[upscale] 540×675 → ${json.width}×${json.height} via RealESRGAN`);

    // 3. Resize back to target dimensions with high-quality lanczos
    return sharp(upscaledBuffer)
      .resize(targetWidth, targetHeight, { fit: "fill", kernel: "lanczos3" })
      .png()
      .toBuffer();
  } catch (err) {
    console.warn(
      "[upscale] Upscaler unavailable, falling back to Sharp resize:",
      err instanceof Error ? err.message : err
    );
    // Graceful fallback — return Sharp resize at target size
    return sharp(buffer)
      .resize(targetWidth, targetHeight, { fit: "fill", kernel: "lanczos3" })
      .png()
      .toBuffer();
  }
}
