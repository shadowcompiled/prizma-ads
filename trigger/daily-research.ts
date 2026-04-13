// trigger/daily-research.ts
// Daily research job — runs at 06:00 Israel time (03:00 UTC, summer UTC+3)
// Fetches trending topics (Tavily) and best hooks (Perplexity) for all 5 pillars.

import { schedules, logger } from "@trigger.dev/sdk/v3";
import { runDailyResearch } from "@/lib/research/research-orchestrator";
import { prisma } from "@/lib/prisma";
import { PILLARS } from "@/lib/config/mailflow";

export const dailyResearch = schedules.task({
  id: "daily-research",
  // 03:00 UTC = 06:00 Israel (summer, UTC+3). Runs before content generation.
  cron: "0 3 * * *",

  run: async () => {
    logger.info("Starting daily research phase", {
      date: new Date().toISOString(),
      pillars: PILLARS,
    });

    const summary = await runDailyResearch();

    logger.info("Research complete", {
      pillarsResearched: summary.pillarsResearched,
      pillarsFailed: summary.pillarsFailed,
    });

    // Log each researched pillar to GenerationLog
    for (const pillar of summary.pillarsResearched) {
      await prisma.generationLog.create({
        data: {
          pillar,
          post_type: "feed",
          stage: "research",
          model_used: "tavily+perplexity-sonar",
          success: true,
          tokens_used: 0,
          duration_ms: 0,
        },
      });
    }

    for (const pillar of summary.pillarsFailed) {
      await prisma.generationLog.create({
        data: {
          pillar,
          post_type: "feed",
          stage: "research",
          model_used: "tavily+perplexity-sonar",
          success: false,
          error_message: "Research failed — check API keys",
          tokens_used: 0,
          duration_ms: 0,
        },
      });
    }

    return summary;
  },
});
