// lib/media/cloudinary.ts
// Upload media buffers to Cloudinary without writing to disk.
// Uses upload_stream for pure buffer streaming — safe in serverless environments.

import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

interface UploadOptions {
  folder: string;
  filename: string;
  resourceType?: "image" | "video" | "raw"; // Cloudinary uses "video" for audio too
  format?: string;
}

/**
 * Upload a Buffer to Cloudinary and return the secure URL.
 * Never writes to /tmp — pure stream-based upload.
 */
export async function uploadBuffer(
  buffer: Buffer,
  options: UploadOptions
): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: options.filename,
        resource_type: options.resourceType ?? "image",
        format: options.format,
        overwrite: true,
      },
      (error, result) => {
        if (error) {
          reject(new Error(`Cloudinary upload failed: ${error.message}`));
        } else if (!result?.secure_url) {
          reject(new Error("Cloudinary upload returned no URL"));
        } else {
          resolve(result.secure_url);
        }
      }
    );
    stream.end(buffer);
  });
}

/**
 * Upload an image from a remote URL to Cloudinary (re-hosts it).
 */
export async function uploadFromUrl(
  url: string,
  options: UploadOptions
): Promise<string> {
  const result = await cloudinary.uploader.upload(url, {
    folder: options.folder,
    public_id: options.filename,
    resource_type: options.resourceType ?? "image",
    format: options.format,
    overwrite: true,
  });
  if (!result.secure_url) throw new Error("Cloudinary upload returned no URL");
  return result.secure_url;
}
