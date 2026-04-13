// POST /api/social/generate
// Manually trigger content generation for a single pillar.
//
// Pipeline:
//   1. Competitor research (Tavily, 4h cache) — fresh context before every generation
//   2. Research cache fetch (today's Tavily trends + hook research)
//   3. Merge competitor insights into research object
//   4. Generate Hebrew content (Gemini) — informed by both research + competitor angles
//   5. Generate carousel images (Nano Banana)
//   6. Generate TTS audio (ElevenLabs) — reels only
//   7. Render reel video (Remotion) — reels only, replaces FFmpeg
//   8. Save DRAFT post to DB

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generatePost } from "@/lib/generation/content-generator";
import { generateCarouselImages } from "@/lib/generation/image-generator";
import { generateHebrewTTS } from "@/lib/generation/voice-generator";
import { getResearchForPillar } from "@/lib/research/research-orchestrator";
import { researchCompetitors } from "@/lib/research/competitors";
import { calculateActualCost, formatCost } from "@/lib/costs";
import type { PostTypeKey } from "@/lib/generation/content-generator";
import type { PillarKey } from "@/lib/config/mailflow";
import type { ResearchCache } from "@prisma/client";
import type { Prisma } from "@prisma/client";

function checkAuth(request: NextRequest): boolean {
  const auth = request.headers.get("authorization") ?? "";
  return auth.replace("Bearer ", "").trim() === process.env.ADMIN_SECRET;
}

export async function POST(request: NextRequest) {
  if (!checkAuth(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const pillar = body.pillar as PillarKey;
  const postType = (body.postType as PostTypeKey) ?? "carousel";
  const referencePhotoUrl = body.referencePhotoUrl as string | undefined;

  const validPillars = ["education", "before_after", "tips", "proof", "bts"];
  if (!validPillars.includes(pillar)) {
    return NextResponse.json(
      { error: `Invalid pillar. Use: ${validPillars.join(", ")}` },
      { status: 400 }
    );
  }

  try {
    console.log(`[generate] Starting generation — pillar: ${pillar}, type: ${postType}`);
    const imageModel = process.env.IMAGE_GEN_MODEL ?? "gemini-2.0-flash-exp-image-generation";

    // ── Step 1: Competitor research (runs in parallel with research cache fetch) ──
    // This runs BEFORE content generation so Gemini knows what competitors are
    // currently publishing and can take a differentiated angle.
    console.log("[generate] Running competitor research + fetching trend cache in parallel...");
    const [competitorInsights, research] = await Promise.all([
      researchCompetitors(),                  // Tavily (cached 4h, ~1s if cached)
      getResearchForPillar(pillar),           // DB cache fetch
    ]);

    console.log(
      `[generate] Competitor insights: ${competitorInsights.length} | ` +
      `Research cache: ${research ? "hit" : "miss"}`
    );

    // ── Step 2: Merge competitor insights into research object ────────────────
    // Inject competitor insights into hook_data.insights so content-generator
    // reads them as the "🏢" prefixed lines it already knows how to handle.
    let enrichedResearch: ResearchCache | null = research;
    if (research && competitorInsights.length > 0) {
      const hookData = research.hook_data as {
        hooks: string[];
        insights?: string[];
      };
      enrichedResearch = {
        ...research,
        hook_data: {
          ...hookData,
          insights: [
            ...(hookData.insights ?? []),
            ...competitorInsights,
          ],
        } as unknown as Prisma.JsonValue,
      };
    } else if (!research && competitorInsights.length > 0) {
      // No DB research yet — create a synthetic research object with just competitor data
      enrichedResearch = {
        id: "synthetic",
        pillar,
        date: new Date().toISOString().split("T")[0],
        trend_data: [] as unknown as Prisma.JsonValue,
        hook_data: {
          hooks: [],
          insights: competitorInsights,
        } as unknown as Prisma.JsonValue,
        created_at: new Date(),
      };
    }

    // ── Step 3: Generate Hebrew content ───────────────────────────────────────
    const content = await generatePost(pillar, postType, enrichedResearch);

    // ── Step 4: Generate images ───────────────────────────────────────────────
    const images = await generateCarouselImages(
      content.image_prompts,
      pillar,
      referencePhotoUrl,
      content.slide_texts
    );

    // ── Step 5: TTS audio (reel only) ─────────────────────────────────────────
    let audioUrl: string | undefined;
    let audioChars = 0;
    let wordTimings: import("@/lib/generation/voice-generator").WordTiming[] = [];
    if (postType === "reel") {
      try {
        const audio = await generateHebrewTTS(content.tts_script, pillar);
        audioUrl = audio.cloudinaryUrl;
        audioChars = content.tts_script.length;
        wordTimings = audio.wordTimings;
        console.log(`[generate] TTS audio generated — ${wordTimings.length} word timings`);
      } catch (err) {
        console.warn("[generate] TTS failed (non-fatal):", err);
      }
    }

    // ── Step 6: Save DRAFT post ───────────────────────────────────────────────
    const post = await prisma.socialPost.create({
      data: {
        pillar,
        post_type: postType,
        hook: content.hook,
        caption: content.caption,
        hashtags: content.hashtags,
        slide_texts: content.slide_texts,
        image_urls: images.map((img) => img.cloudinaryUrl),
        audio_url: audioUrl ?? null,
        reference_photo_url: referencePhotoUrl ?? null,
        status: "DRAFT",
        research_data: enrichedResearch
          ? {
              trend_data: enrichedResearch.trend_data,
              hook_data: enrichedResearch.hook_data,
              competitor_insights: competitorInsights,
            }
          : { competitor_insights: competitorInsights },
      },
    });

    // ── Step 7: Render Remotion reel (reel only, non-blocking save) ───────────
    let videoUrl: string | undefined;
    if (postType === "reel" && images.length > 0) {
      try {
        console.log(`[generate] Rendering Remotion reel for ${images.length} slides...`);
        const { renderCarouselReel } = await import("@/lib/media/remotion-renderer");

        const reel = await renderCarouselReel({
          slides: images.map((img, i) => ({
            imageUrl: img.cloudinaryUrl,
            text: content.slide_texts[i] ?? "",
          })),
          audioUrl,
          pillar,
          wordTimings,
        });

        videoUrl = reel.videoUrl;

        await prisma.socialPost.update({
          where: { id: post.id },
          data: { video_url: videoUrl },
        });

        console.log(`[generate] Reel rendered: ${videoUrl}`);
      } catch (err) {
        console.warn(
          "[generate] Remotion render failed (non-fatal):",
          err instanceof Error ? err.message : err
        );
      }
    }

    // ── Step 8: Calculate cost ────────────────────────────────────────────────
    const cost = calculateActualCost({
      inputTokens: Math.round(content.tokens_used * 0.4),
      outputTokens: content.tokens_used,
      imageModel,
      imagesGenerated: images.length,
      audioChars,
      tavilySearches: (research ? 1 : 0) + (competitorInsights.length > 0 ? 1 : 0),
    });

    return NextResponse.json({
      success: true,
      post_id: post.id,
      images_generated: images.length,
      audio_generated: !!audioUrl,
      video_generated: !!videoUrl,
      competitor_insights: competitorInsights.length,
      cost: {
        total: cost.total,
        total_formatted: formatCost(cost.total),
        breakdown: {
          images: cost.images,
          content: cost.content,
          audio: cost.audio,
          research: cost.research,
        },
        image_model: imageModel,
      },
    });
  } catch (error) {
    console.error("[generate] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Generation failed" },
      { status: 500 }
    );
  }
}
