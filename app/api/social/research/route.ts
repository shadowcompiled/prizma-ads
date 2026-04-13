// POST /api/social/research — trigger research for all pillars
// GET  /api/social/research?pillar=education&date=2026-04-12 — get cached research
import { NextRequest, NextResponse } from "next/server";
import { runDailyResearch, getResearchForPillar } from "@/lib/research/research-orchestrator";
import type { PillarKey } from "@/lib/config/mailflow";

function checkAuth(request: NextRequest): boolean {
  const auth = request.headers.get("authorization") ?? "";
  return auth.replace("Bearer ", "").trim() === process.env.ADMIN_SECRET;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const pillar = searchParams.get("pillar") as PillarKey | null;
  const date = searchParams.get("date") ?? undefined;

  if (!pillar) {
    return NextResponse.json({ error: "pillar param required" }, { status: 400 });
  }

  const cache = await getResearchForPillar(pillar, date);
  if (!cache) {
    return NextResponse.json({ error: "No research found for this pillar/date" }, { status: 404 });
  }
  return NextResponse.json(cache);
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runDailyResearch();
  return NextResponse.json(summary);
}
