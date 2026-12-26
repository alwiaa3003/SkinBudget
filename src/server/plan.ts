import { createHash } from "node:crypto";
import type { Prisma, RoutineItemStatus } from "@/generated/prisma/client";
import type { Db } from "@/lib/db";
import { ENGINE_VERSION } from "@/lib/engine/config";
import { generatePlan, normaliseRequest } from "@/lib/engine/plan";
import type { EngineProduct, PlanRequest, PlanResult, PurchaseItem } from "@/lib/engine/types";
import { queryEngineCatalogue, queryEngineInventory } from "@/server/engine-data";
import { getProfileAndBudget } from "@/server/profile";

export interface SavedPlan {
  id: string;
  createdAt: Date;
  result: PlanResult;
}

export type GenerateOutcome =
  | { status: "saved" | "unchanged"; plan: SavedPlan }
  | { status: "no-profile" };

function fingerprint(result: PlanResult): string {
  const rest: Partial<PlanResult> = { ...result };
  delete rest.generatedAt;
  return createHash("sha256").update(JSON.stringify(rest)).digest("hex");
}

function statusFor(item: PurchaseItem): RoutineItemStatus {
  if (item.tier === "optional") return "OPTIONAL";
  return item.fitsBudget ? "BUY_NOW" : "DEFERRED";
}

function isCompatible(result: unknown): result is PlanResult {
  if (!result || typeof result !== "object") return false;
  const version = (result as { engineVersion?: unknown }).engineVersion;
  return typeof version === "string" && version.split(".")[0] === ENGINE_VERSION.split(".")[0];
}

export async function getLatestPlan(db: Db, userId: string): Promise<SavedPlan | null> {
  const routine = await db.routine.findFirst({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, result: true },
  });
  if (!routine || !isCompatible(routine.result)) return null;
  return { id: routine.id, createdAt: routine.createdAt, result: routine.result };
}

async function latestRequest(db: Db, userId: string): Promise<PlanRequest> {
  const latest = await getLatestPlan(db, userId);
  return normaliseRequest(latest?.result.request);
}

export interface GenerateOptions {
  catalogue: EngineProduct[];
  request?: PlanRequest;
  adjust?: (current: PlanRequest) => PlanRequest;
  now?: Date;
}

export async function generateAndSavePlan(db: Db, userId: string, options: GenerateOptions): Promise<GenerateOutcome> {
  const now = options.now ?? new Date();
  const [{ profile, budget }, inventory, carried, latest] = await Promise.all([
    getProfileAndBudget(db, userId),
    queryEngineInventory(db, userId),
    latestRequest(db, userId),
    db.routine.findFirst({ where: { userId }, orderBy: { createdAt: "desc" }, select: { id: true, engineMeta: true } }),
  ]);
  if (!profile || !budget) return { status: "no-profile" };

  let request = options.request ?? carried;
  if (options.adjust) request = options.adjust(request);

  const result = generatePlan({
    profile,
    budget,
    inventory,
    catalogue: options.catalogue,
    request: normaliseRequest(request),
    now,
  });
  const print = fingerprint(result);

  if (latest && (latest.engineMeta as { fingerprint?: string } | null)?.fingerprint === print) {
    const existing = await getLatestPlan(db, userId);
    if (existing) return { status: "unchanged", plan: existing };
  }

  const items: Prisma.RoutineItemCreateWithoutRoutineInput[] = [
    ...result.owned.map((o) => ({
      product: { connect: { id: o.product.id } },
      category: o.category,
      status: "OWNED" as const,
      priority: 0,
      pricePaise: o.cost?.upfrontPaise ?? null,
      explanation: o.explanation.summary,
    })),
    ...result.purchases.map((p) => ({
      product: { connect: { id: p.candidate.product.id } },
      category: p.category,
      status: statusFor(p),
      priority: p.priority,
      pricePaise: p.candidate.cost?.upfrontPaise ?? null,
      explanation: p.explanation.summary,
    })),
  ];

  const recommendations: Prisma.RecommendationCreateWithoutRoutineInput[] = [];
  const seen = new Set<string>();
  for (const report of result.categories) {
    const shown = result.purchases.find((p) => p.category === report.category);
    const ranked = [
      ...(shown ? [{ candidate: shown.candidate, explanation: shown.explanation }] : []),
      ...report.alternatives.map((a) => ({ candidate: a.candidate, explanation: a.explanation })),
    ];
    ranked.forEach((entry, i) => {
      if (seen.has(entry.candidate.product.id)) return;
      seen.add(entry.candidate.product.id);
      recommendations.push({
        product: { connect: { id: entry.candidate.product.id } },
        category: report.category,
        score: entry.candidate.score.total,
        scoreBreakdown: entry.candidate.score as unknown as Prisma.InputJsonValue,
        rank: i + 1,
        explanation: entry.explanation.summary,
      });
    });
  }

  const routine = await db.routine.create({
    data: {
      user: { connect: { id: userId } },
      budgetPaise: budget.monthlyBudgetPaise,
      budgetMode: budget.mode,
      totalPurchaseCostPaise: result.budget.upfrontPaise,
      estimatedMonthlyCostPaise: result.budget.monthlyRoutinePaise,
      engineMeta: {
        engineVersion: result.engineVersion,
        weights: result.weights,
        request: result.request,
        optimiser: result.optimiser,
        fingerprint: print,
      } as unknown as Prisma.InputJsonValue,
      result: result as unknown as Prisma.InputJsonValue,
      items: { create: items },
      recommendations: { create: recommendations },
    },
    select: { id: true, createdAt: true },
  });

  return { status: "saved", plan: { id: routine.id, createdAt: routine.createdAt, result } };
}

export async function listPlans(db: Db, userId: string, take = 10) {
  return db.routine.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, createdAt: true, budgetPaise: true, budgetMode: true, totalPurchaseCostPaise: true, estimatedMonthlyCostPaise: true },
  });
}

export async function refreshPlanAfterMerge(db: Db, accountId: string): Promise<GenerateOutcome | null> {
  try {
    return await generateAndSavePlan(db, accountId, { catalogue: await queryEngineCatalogue(db) });
  } catch (error) {
    console.error("Couldn't refresh the plan after merging guest data:", error instanceof Error ? error.name : "unknown");
    return null;
  }
}
