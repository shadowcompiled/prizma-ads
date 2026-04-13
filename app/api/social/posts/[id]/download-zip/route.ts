// GET /api/social/posts/:id/download-zip
// Returns a ZIP archive containing all slide images + a caption.txt for the post.
// Allows the user to download everything they need to manually publish to Instagram.

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import JSZip from "jszip";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const post = await prisma.socialPost.findUnique({ where: { id } });
  if (!post) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const zip = new JSZip();

  // ── Download and add each slide image ──────────────────────────────────────
  const imageUrls = post.image_urls as string[];
  let downloaded = 0;

  await Promise.allSettled(
    imageUrls.map(async (url, i) => {
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = await res.arrayBuffer();
        const pad = String(i + 1).padStart(2, "0");
        zip.file(`slide-${pad}.png`, buf);
        downloaded++;
      } catch (err) {
        console.warn(`[download-zip] Slide ${i + 1} failed:`, err instanceof Error ? err.message : err);
      }
    })
  );

  // ── Build caption.txt ───────────────────────────────────────────────────────
  const hashtags = (post.hashtags as string[]).map((h) => `#${h}`).join(" ");
  const slideTexts = (post.slide_texts as string[])
    .map((t, i) => `שקופית ${i + 1}: ${t}`)
    .join("\n");

  const captionTxt = [
    `=== הוק ===`,
    post.hook,
    ``,
    `=== כיתוב ===`,
    post.caption,
    ``,
    `=== האשטאגים ===`,
    hashtags,
    ``,
    `=== טקסטים לשקופיות ===`,
    slideTexts,
  ].join("\n");

  zip.file("caption.txt", captionTxt);

  // ── Generate ZIP buffer ─────────────────────────────────────────────────────
  const zipBuffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  const date = new Date(post.created_at).toISOString().split("T")[0];
  const filename = `mailflow-${post.pillar}-${date}.zip`;

  return new NextResponse(zipBuffer.buffer as ArrayBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(zipBuffer.length),
    },
  });
}
