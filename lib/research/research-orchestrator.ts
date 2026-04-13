// lib/research/research-orchestrator.ts
// Orchestrates daily research for all 5 pillars.
// Runs Tavily + Perplexity for each pillar, caches in ResearchCache.

import { prisma } from "@/lib/prisma";
import { PILLARS, type PillarKey, getPillarConfig } from "@/lib/config/mailflow";
import { searchTrending } from "./tavily";
import { researchHooks } from "./perplexity";
import { researchCompetitors } from "./competitors";
import type { ResearchCache } from "@prisma/client";
import type { Prisma } from "@prisma/client";

export interface ResearchSummary {
  date: string;
  pillarsResearched: PillarKey[];
  pillarsFailed: PillarKey[];
  cached: boolean;
}

/**
 * Run daily research for all pillars.
 * Skips pillars that already have cached research for today.
 */
export async function runDailyResearch(): Promise<ResearchSummary> {
  const date = getTodayISO();
  const pillarsResearched: PillarKey[] = [];
  const pillarsFailed: PillarKey[] = [];

  // Run competitor research once per daily cycle (pillar-independent)
  const competitorInsights = await researchCompetitors();

  for (const pillar of PILLARS) {
    const config = getPillarConfig(pillar);

    // Check if already cached for today
    const existing = await prisma.researchCache.findUnique({
      where: { pillar_date: { pillar, date } },
    });
    if (existing) {
      console.log(`[research] Cache hit for ${pillar} on ${date}`);
      pillarsResearched.push(pillar);
      continue;
    }

    try {
      console.log(`[research] Researching pillar: ${pillar}`);

      // Run Tavily + Perplexity in parallel
      const [trendData, hookData] = await Promise.all([
        searchTrending(config.researchQuery, { maxResults: 5, searchDepth: "advanced", days: 7 }),
        researchHooks(config.label, config.hookQuery),
      ]);

      // Merge competitor insights into hook_data.insights (prefixed with 🏢 for filtering)
      const enrichedHookData = {
        ...hookData,
        insights: [...(hookData.insights ?? []), ...competitorInsights],
      };

      await prisma.researchCache.upsert({
        where: { pillar_date: { pillar, date } },
        create: { pillar, date, trend_data: trendData as unknown as Prisma.InputJsonValue, hook_data: enrichedHookData as unknown as Prisma.InputJsonValue },
        update: { trend_data: trendData as unknown as Prisma.InputJsonValue, hook_data: enrichedHookData as unknown as Prisma.InputJsonValue },
      });

      pillarsResearched.push(pillar);
    } catch (error) {
      console.error(`[research] Failed for ${pillar}:`, error);
      pillarsFailed.push(pillar);
    }

    // Throttle between pillars to respect rate limits
    await sleep(500);
  }

  return { date, pillarsResearched, pillarsFailed, cached: false };
}

/**
 * Get research cache for a specific pillar and date.
 * Returns null if not cached — caller should still proceed with generation.
 */
export async function getResearchForPillar(
  pillar: PillarKey,
  date?: string
): Promise<ResearchCache | null> {
  const targetDate = date ?? getTodayISO();
  return prisma.researchCache.findUnique({
    where: { pillar_date: { pillar, date: targetDate } },
  });
}

function getTodayISO(): string {
  return new Date().toISOString().split("T")[0];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
