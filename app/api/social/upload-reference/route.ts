// POST /api/social/upload-reference
// Accept a user-uploaded reference photo, upload it to Cloudinary, return the URL.
// The URL is later passed to /api/social/generate as referencePhotoUrl for img2img.

import { NextRequest, NextResponse } from "next/server";
import { uploadBuffer } from "@/lib/media/cloudinary";

function checkAuth(request: NextRequest): boolean {
  const auth = request.headers.get("authorization") ?? "";
  return auth.replace("Bearer ", "").trim() === process.env.ADMIN_SECRET;
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file") as File | null;
  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json(
      { error: `Invalid file type "${file.type}". Allowed: jpeg, png, webp, heic` },
      { status: 400 }
    );
  }

  const maxBytes = 10 * 1024 * 1024; // 10 MB
  if (file.size > maxBytes) {
    return NextResponse.json({ error: "File too large (max 10 MB)" }, { status: 400 });
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const date = new Date().toISOString().split("T")[0];
    const filename = `ref-${Date.now()}`;

    const url = await uploadBuffer(buffer, {
      folder: `mailflow/social/references/${date}`,
      filename,
      resourceType: "image",
    });

    return NextResponse.json({ url });
  } catch (error) {
    console.error("[upload-reference] Cloudinary upload failed:", error);
    return NextResponse.json(
      { error: "Upload failed" },
      { status: 500 }
    );
  }
}
