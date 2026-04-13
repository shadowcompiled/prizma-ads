// trigger/daily-generation.ts
// Daily content generation job — runs at 07:00 Israel time (04:00 UTC, summer)
// Generates 5 carousel posts (one per pillar), each with images + TTS audio.
// All posts saved as DRAFT — admin must approve before publishing.
//
// Cost mode (USE_GEMINI_BATCH=true in env):
//   All 5 text-generation requests are submitted as a single Gemini Batch API
//   job (50% cost reduction vs sequential). Results ready in ~2-5 minutes.
//   Falls back to sequential if the batch API is unavailable.

import { schedules, logger } from "@trigger.dev/sdk/v3";
import { prisma } from "@/lib/prisma";
import { PILLARS, type PillarKey } from "@/lib/config/mailflow";
import { generatePost, generateAllPostsBatch } from "@/lib/generation/content-generator";
import { generateCarouselImages } from "@/lib/generation/image-generator";
import { generateHebrewTTS } from "@/lib/generation/voice-generator";
import { getResearchForPillar } from "@/lib/research/research-orchestrator";
import type { ResearchCache } from "@prisma/client";

export const dailyGeneration = schedules.task({
  id: "daily-generation",
  // 04:00 UTC = 07:00 Israel (summer, UTC+3). Runs after daily-research.
  cron: "0 4 * * *",

  run: async () => {
    const today = new Date().toISOString().split("T")[0];
    const useBatch = process.env.USE_GEMINI_BATCH === "true";
    const results: Array<{ pillar: string; postId?: string; error?: string }> = [];

    logger.info("Starting daily content generation", {
      date: today,
      pillars: PILLARS,
      mode: useBatch ? "batch (50% cost)" : "sequential",
    });

    // ── Step 1: Fetch all research upfront ───────────────────────────────────
    const researchMap = new Map<PillarKey, ResearchCache | null>();
    for (const pillar of PILLARS) {
      const research = await getResearchForPillar(pillar, today);
      researchMap.set(pillar, research);
      if (!research) {
        logger.warn(`No research found for ${pillar} — will generate without research context`);
      }
    }

    // ── Step 2: Generate all text content ────────────────────────────────────
    // Batch mode: one API call for all 5 pillars at 50% cost
    // Sequential mode: one call per pillar at full cost
    let contentMap: Map<PillarKey, Awaited<ReturnType<typeof generatePost>>>;

    if (useBatch) {
      logger.info("Using Gemini Batch API for text generation (50% cost mode)");
      contentMap = await generateAllPostsBatch([...PILLARS], researchMap, "carousel");
      logger.info(`Batch content generation complete — ${contentMap.size}/${PILLARS.length} pillars succeeded`);
    } else {
      contentMap = new Map();
      for (const pillar of PILLARS) {
        try {
          const research = researchMap.get(pillar) ?? null;
          const content = await generatePost(pillar, "carousel", research);
          contentMap.set(pillar, content);
          logger.info(`Content generated for ${pillar}`, {
            hook: content.hook.slice(0, 60),
            tokens: content.tokens_used,
          });
        } catch (err) {
          logger.error(`Text generation failed for ${pillar}`, { error: String(err) });
        }
        // Throttle between pillars
        await sleep(2000);
      }
    }

    // ── Step 3: Images + TTS + DB save per pillar ─────────────────────────────
    for (const pillar of PILLARS) {
      const content = contentMap.get(pillar);
      if (!content) {
        results.push({ pillar, error: "Content generation failed" });
        continue;
      }

      const start = Date.now();
      logger.info(`Generating images + audio for pillar: ${pillar}`);

      try {
        // Generate images (parallel when USE_PARALLEL_IMAGES=true)
        const images = await generateCarouselImages(
          content.image_prompts,
          pillar,
          undefined,
          content.slide_texts
        );
        logger.info(`Images generated for ${pillar}`, {
          count: images.length,
          providers: [...new Set(images.map((i) => i.provider))],
        });

        // Generate Hebrew TTS via ElevenLabs v3
        let audioUrl: string | null = null;
        try {
          const audio = await generateHebrewTTS(content.tts_script, pillar);
          audioUrl = audio.cloudinaryUrl;
          logger.info(`TTS generated for ${pillar}`, { duration: audio.durationEstimateSec });
        } catch (ttsError) {
          logger.warn(`TTS failed for ${pillar} (non-fatal)`, { error: String(ttsError) });
        }

        // Save as DRAFT
        const research = researchMap.get(pillar);
        const post = await prisma.socialPost.create({
          data: {
            pillar,
            post_type: "carousel",
            hook: content.hook,
            caption: content.caption,
            hashtags: content.hashtags,
            slide_texts: content.slide_texts,
            image_urls: images.map((img) => img.cloudinaryUrl),
            audio_url: audioUrl,
            status: "DRAFT",
            research_data: research
              ? { trend_data: research.trend_data, hook_data: research.hook_data }
              : undefined,
          },
        });

        logger.info(`DRAFT post created for ${pillar}`, {
          post_id: post.id,
          images: images.length,
          has_audio: !!audioUrl,
          duration_ms: Date.now() - start,
        });

        results.push({ pillar, postId: post.id });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`Media generation/save failed for ${pillar}`, { error: message });
        results.push({ pillar, error: message });
      }

      // Small gap between pillars to avoid media API hammering
      if (PILLARS.indexOf(pillar) < PILLARS.length - 1) {
        await sleep(2000);
      }
    }

    const successful = results.filter((r) => r.postId).length;
    const failed = results.filter((r) => r.error).length;

    logger.info("Daily generation complete", {
      successful,
      failed,
      batch_mode: useBatch,
      results,
    });
    return { successful, failed, batch_mode: useBatch, results };
  },
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
