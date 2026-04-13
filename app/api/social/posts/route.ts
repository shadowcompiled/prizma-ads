// GET /api/social/posts?status=DRAFT&pillar=education&page=1&limit=10
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { PostStatus, Pillar } from "@prisma/client";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status") as PostStatus | null;
  const pillar = searchParams.get("pillar") as Pillar | null;
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1"));
  const limit = Math.min(50, parseInt(searchParams.get("limit") ?? "20"));
  const skip = (page - 1) * limit;

  const where = {
    ...(status ? { status } : {}),
    ...(pillar ? { pillar } : {}),
  };

  const [posts, total] = await Promise.all([
    prisma.socialPost.findMany({
      where,
      orderBy: { created_at: "desc" },
      skip,
      take: limit,
    }),
    prisma.socialPost.count({ where }),
  ]);

  return NextResponse.json({ posts, total, page, limit });
}
