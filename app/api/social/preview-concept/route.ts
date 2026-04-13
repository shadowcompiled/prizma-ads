// POST /api/social/preview-concept
// Fast (~5-8s) text-only concept preview — shows hook, slide titles, and
// image direction before the user commits to the full 2-3 minute generation.
// Also advises the user what reference photo to upload for best results.

import { NextRequest, NextResponse } from "next/server";
import { generatePostConcept } from "@/lib/generation/content-generator";
import { getResearchForPillar } from "@/lib/research/research-orchestrator";
import type { PostTypeKey, PillarKey } from "@/lib/generation/content-generator";

function checkAuth(request: NextRequest): boolean {
  const auth = request.headers.get("authorization") ?? "";
  return auth.replace("Bearer ", "").trim() === process.env.ADMIN_SECRET;
}

const VALID_PILLARS = ["education", "before_after", "tips", "proof", "bts"];

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const pillar = body.pillar as PillarKey;
  const postType = (body.postType as PostTypeKey) ?? "carousel";

  if (!VALID_PILLARS.includes(pillar)) {
    return NextResponse.json(
      { error: `Invalid pillar. Use: ${VALID_PILLARS.join(", ")}` },
      { status: 400 }
    );
  }

  try {
    // Inject today's research context if available (uses cached data — fast)
    const research = await getResearchForPillar(pillar);
    const concept = await generatePostConcept(pillar, postType, research);
    return NextResponse.json(concept);
  } catch (error) {
    console.error("[preview-concept] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Concept preview failed" },
      { status: 500 }
    );
  }
}
