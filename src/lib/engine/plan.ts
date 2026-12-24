/**
 * The recommendation pipeline: inventory → needs → filtering → scoring → optimisation →
 * prioritisation → explanations. `generatePlan` is a pure function of its input.
 */
import { flexibleCeiling } from "@/lib/budget-scale";
import { resolveConfig, type EngineConfig } from "@/lib/engine/config";
import { costSnapshot } from "@/lib/engine/costs";
import {
  categoryLabel,
  describeExclusion,
  explainScored,
  listFormat,
  money,
  preferenceLabel,
} from "@/lib/engine/explain";
import { familyEvidence, leaveOnStrongActives } from "@/lib/engine/families";
import { categoryMedianUnitPaise } from "@/lib/engine/fit";
import { avoidedFamilyConflicts, hardExclusions, preferenceFilter } from "@/lib/engine/filter";
import { assessInventoryItem } from "@/lib/engine/inventory";
import { compareValues, optimise, type OptimiseGroup } from "@/lib/engine/optimise";
import { prioritise, type UnrankedPurchase } from "@/lib/engine/prioritise";
import { buildSchedule, type ScheduleInput } from "@/lib/engine/schedule";
import { scoreProduct } from "@/lib/engine/score";
import type {
  Alternative,
  CategoryOutcome,
  CategoryReport,
  EngineInput,
  EngineInventoryItem,
  EngineProduct,
  ExclusionReason,
  Explanation,
  InventoryAssessment,
  OwnedRoutineItem,
  PlanRequest,
  PlanResult,
  PlanWarning,
  PriceSnapshot,
  ProductSnapshot,
  PurchaseItem,
  PurchaseTier,
  ScoredProduct,
} from "@/lib/engine/types";
import { getPriceFreshness } from "@/lib/pricing";
import { CATEGORIES, type CategoryValue } from "@/lib/vocabulary";

const SCORE_SCALE = 10_000;

export function toProductSnapshot(p: EngineProduct): ProductSnapshot {
  const key = p.ingredients.filter((i) => i.isKey);
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    brandName: p.brandName,
    category: p.category,
    sizeValue: p.sizeValue,
    sizeUnit: p.sizeUnit,
    keyIngredients: (key.length > 0 ? key : p.ingredients).map((i) => ({ name: i.name, concentration: i.concentration })),
    claims: p.claims,
    texture: p.texture,
    finish: p.finish,
    spf: p.spf,
    ingredientListStatus: p.ingredientListStatus,
    verificationStatus: p.verificationStatus,
  };
}

function priceSnapshot(p: EngineProduct, now: Date): PriceSnapshot | null {
  if (!p.price) return null;
  const verifiedAt = p.price.verifiedAt;
  return {
    pricePaise: p.price.pricePaise,
    mrpPaise: p.price.mrpPaise,
    verifiedAt,
    freshness: getPriceFreshness(verifiedAt ? new Date(verifiedAt) : null, now),
  };
}

export function normaliseRequest(request: PlanRequest | null | undefined): PlanRequest {
  const pins: PlanRequest["pins"] = {};
  for (const category of CATEGORIES) {
    const id = request?.pins?.[category];
    if (typeof id === "string" && id.length > 0) pins[category] = id;
  }
  const skipped = CATEGORIES.filter((c) => request?.skipped?.includes(c));
  return { pins, skipped };
}

interface OwnedEval {
  item: EngineInventoryItem;
  assessment: InventoryAssessment;
  scored: ScoredProduct;
  conflicts: ExclusionReason[];
}

interface Group {
  category: CategoryValue;
  tier: PurchaseTier;
  options: ScoredProduct[];
  /** For replacements: the owned item being replaced. */
  replaces: OwnedEval | null;
}

export function generatePlan(input: EngineInput, overrides: Partial<EngineConfig> = {}): PlanResult {
  const config = resolveConfig(overrides);
  const { profile, budget, now } = input;
  const request = normaliseRequest(input.request);
  const budgetPaise = budget.monthlyBudgetPaise;
  const ceilingPaise =
    budget.mode === "FLEXIBLE" && budget.flexPercent > 0
      ? flexibleCeiling(budgetPaise / 100, budget.flexPercent) * 100
      : budgetPaise;
  const warnings: PlanWarning[] = [];

  // Median unit price per category, from every priced public product.
  const medianUnit = {} as Record<CategoryValue, number | null>;
  for (const category of CATEGORIES) {
    medianUnit[category] = categoryMedianUnitPaise(category, input.catalogue);
  }

  const score = (product: EngineProduct, userPackDays?: number | null): ScoredProduct => {
    const result = scoreProduct(product, {
      profile,
      budgetPaise,
      medianUnitPaise: medianUnit[product.category],
      config,
      now,
    });
    return {
      product: toProductSnapshot(product),
      price: priceSnapshot(product, now),
      cost: product.price ? costSnapshot(product, product.price.pricePaise, config, userPackDays) : null,
      score: result.breakdown,
      preferences: result.preferences,
      certainty: result.certainty,
      strongActives: leaveOnStrongActives(product, config.strongActiveFamilies),
    };
  };

  // ── 1. Inventory ──────────────────────────────────────────
  const ownedByCategory = new Map<CategoryValue, OwnedEval[]>();
  for (const item of input.inventory) {
    const evaluation: OwnedEval = {
      item,
      assessment: assessInventoryItem(item, now, config),
      scored: score(item.product, item.estimatedUsageDays),
      conflicts: avoidedFamilyConflicts(item.product, profile),
    };
    const list = ownedByCategory.get(item.product.category) ?? [];
    list.push(evaluation);
    ownedByCategory.set(item.product.category, list);
  }

  const routineOwned = new Map<CategoryValue, OwnedEval>();
  const unusedOwned = new Map<CategoryValue, CategoryReport["unusedOwned"]>();
  const needsReplacement = new Set<CategoryValue>();
  let ownedConflicts = 0;

  for (const category of CATEGORIES) {
    const owned = ownedByCategory.get(category) ?? [];
    const usable = owned
      .filter((o) => o.assessment.state !== "used-up" && o.conflicts.length === 0)
      .sort(
        (a, b) =>
          b.scored.score.total - a.scored.score.total ||
          (a.assessment.daysLeft ?? Infinity) - (b.assessment.daysLeft ?? Infinity) ||
          a.item.id.localeCompare(b.item.id),
      );
    const chosen = usable[0];
    if (chosen) {
      routineOwned.set(category, chosen);
      if (!usable.some((o) => o.assessment.state === "usable")) needsReplacement.add(category);
    }
    const unused: CategoryReport["unusedOwned"] = [];
    for (const o of owned) {
      if (o === chosen) continue;
      if (o.conflicts.length > 0) {
        ownedConflicts++;
        unused.push({ inventoryId: o.item.id, productId: o.item.product.id, name: o.item.product.name, why: "conflict", detail: describeExclusion(o.conflicts[0]!) });
      } else if (o.assessment.state === "used-up") {
        unused.push({ inventoryId: o.item.id, productId: o.item.product.id, name: o.item.product.name, why: "used-up", detail: null });
      } else {
        unused.push({ inventoryId: o.item.id, productId: o.item.product.id, name: o.item.product.name, why: "spare", detail: null });
      }
    }
    unusedOwned.set(category, unused);
  }
  if (ownedConflicts > 0) warnings.push({ kind: "owned-conflict", count: ownedConflicts });

  // Strong actives already in the routine from owned products.
  const fixedActives = [...routineOwned.values()].filter((o) => o.scored.strongActives.length > 0).length;
  const activeLimit = profile.skinType === "SENSITIVE" ? config.maxLeaveOnActivesSensitive : config.maxLeaveOnActives;
  const remainingActives = Math.max(0, activeLimit - fixedActives);
  if (fixedActives > activeLimit) warnings.push({ kind: "actives-limit", limit: activeLimit, fromOwned: fixedActives });

  // ── 2. Needs ──────────────────────────────────────────────
  const outcomes = new Map<CategoryValue, CategoryOutcome>();
  const groupTier = new Map<CategoryValue, PurchaseTier>();
  for (const category of config.categoryOrder) {
    const core = config.coreCategories.includes(category);
    const skipped = request.skipped.includes(category);
    if (routineOwned.has(category)) {
      const replace = needsReplacement.has(category);
      outcomes.set(category, { kind: replace ? "owned-replace-soon" : "owned" });
      if (replace && !skipped) groupTier.set(category, "replacement");
      continue;
    }
    if (skipped) {
      outcomes.set(category, { kind: "skipped" });
      continue;
    }
    if (!core && profile.concerns.length === 0 && !request.pins[category]) {
      outcomes.set(category, { kind: "not-needed", reason: "no-concerns" });
      continue;
    }
    groupTier.set(category, core ? "essential" : "optional");
  }

  // ── 3. Filtering and scoring ─────────────────────────────
  const groups: Group[] = [];
  const categoryStats = new Map<CategoryValue, { considered: number; excluded: number; reasons: Map<ExclusionReason["kind"], number>; notes: string[] }>();
  let outdatedCount = 0;
  const unconfirmedFamilies = new Set<string>();
  let unconfirmedCount = 0;

  for (const category of config.categoryOrder) {
    const tier = groupTier.get(category);
    if (!tier) continue;
    const products = input.catalogue.filter((p) => p.category === category);
    const reasons = new Map<ExclusionReason["kind"], number>();
    const bump = (kind: ExclusionReason["kind"]) => reasons.set(kind, (reasons.get(kind) ?? 0) + 1);
    const eligible: ScoredProduct[] = [];
    for (const product of products) {
      const excluded = hardExclusions(product, { profile, config, now });
      if (excluded.length > 0) {
        for (const kind of new Set(excluded.map((r) => r.kind))) bump(kind);
        continue;
      }
      const replaces = tier === "replacement" ? routineOwned.get(category) : undefined;
      // A replacement for something you own keeps your own estimate of how long a pack lasts.
      const packDays = replaces && replaces.item.product.id === product.id ? replaces.item.estimatedUsageDays : null;
      eligible.push(score(product, packDays));
    }

    const filtered = preferenceFilter(eligible);
    for (let i = 0; i < filtered.excluded.length; i++) bump("preference");
    const notes: string[] = [];
    if (filtered.unmet.length > 0 && filtered.kept.length > 0) {
      notes.push(
        `No ${categoryLabel(category)} in our catalogue is recorded as ${listFormat(filtered.unmet.map(preferenceLabel))}, so we've chosen from the closest matches.`,
      );
    }

    let options = [...filtered.kept].sort(
      (a, b) =>
        b.score.total - a.score.total ||
        a.cost!.upfrontPaise - b.cost!.upfrontPaise ||
        a.product.slug.localeCompare(b.product.slug),
    );

    const pin = request.pins[category];
    if (pin) {
      const pinned = options.find((o) => o.product.id === pin);
      if (pinned) options = [pinned];
      else warnings.push({ kind: "pin-ignored", category, productId: pin });
    }

    // Optional items with zero value can't improve a plan; leave them out of the search.
    if (tier === "optional") options = options.filter((o) => Math.round(o.score.total * config.optionalValueFactor * SCORE_SCALE) > 0);

    categoryStats.set(category, {
      considered: products.length,
      excluded: products.length - filtered.kept.length,
      reasons,
      notes,
    });

    if (options.length === 0) {
      if (tier === "replacement") {
        notes.push(`We couldn't find a suitable replacement for your ${categoryLabel(category)} in our catalogue.`);
        continue;
      }
      const topReasons = [...reasons.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([reason, count]) => ({ reason, count }));
      outcomes.set(category, { kind: "no-candidates", topReasons });
      continue;
    }
    groups.push({ category, tier, options, replaces: tier === "replacement" ? routineOwned.get(category)! : null });
  }

  // ── 4. Optimisation ──────────────────────────────────────
  const toOptimiseGroup = (group: Group): OptimiseGroup => {
    const ownedActive = group.replaces && group.replaces.scored.strongActives.length > 0 ? 1 : 0;
    return {
      key: group.category,
      options: group.options.map((o) => {
        const scoreValue = Math.round(o.score.total * SCORE_SCALE * (group.tier === "optional" ? config.optionalValueFactor : 1));
        return {
          key: o.product.id,
          costPaise: o.cost!.upfrontPaise,
          // A replacement takes the place of the owned product, so it only adds an active
          // if the owned one didn't already have one.
          actives: Math.max(0, (o.strongActives.length > 0 ? 1 : 0) - ownedActive),
          value: [group.tier === "essential" ? 1 : 0, group.tier === "replacement" ? 1 : 0, scoreValue],
        };
      }),
    };
  };

  const base = optimise({
    groups: groups.map(toOptimiseGroup),
    capacityPaise: budgetPaise,
    maxActives: remainingActives,
    maxCapacityUnits: config.maxCapacityUnits,
  });
  let selection = base.choice;
  let run = base;
  let usedFlex = false;

  if (ceilingPaise > budgetPaise) {
    // The flexible allowance may only be used to cover more essential steps or
    // replacements — never for a slightly better score or for optional extras.
    const needed = groups.map((g, i) => ({ g, i })).filter(({ g }) => g.tier !== "optional");
    const flex = optimise({
      groups: needed.map(({ g }) => toOptimiseGroup(g)),
      capacityPaise: ceilingPaise,
      maxActives: remainingActives,
      maxCapacityUnits: config.maxCapacityUnits,
    });
    if (compareValues(flex.value.slice(0, 2), base.value.slice(0, 2)) > 0) {
      usedFlex = true;
      run = flex;
      selection = groups.map(() => null);
      needed.forEach(({ i }, k) => (selection[i] = flex.choice[k] ?? null));
    }
  }

  const chosen = new Map<CategoryValue, ScoredProduct>();
  groups.forEach((g, i) => {
    const pick = selection[i];
    if (pick !== null && pick !== undefined) chosen.set(g.category, g.options[pick]!);
  });
  const upfrontPaise = [...chosen.values()].reduce((sum, c) => sum + c.cost!.upfrontPaise, 0);
  const effectiveCap = usedFlex ? ceilingPaise : budgetPaise;
  const chosenActives = fixedActives + groups.reduce((n, g) => {
    const c = chosen.get(g.category);
    if (!c) return n;
    const ownedActive = g.replaces && g.replaces.scored.strongActives.length > 0 ? 1 : 0;
    return n + Math.max(0, (c.strongActives.length > 0 ? 1 : 0) - ownedActive);
  }, 0);

  // ── 5. Purchases, deferrals and explanations ──────────────
  const unranked: UnrankedPurchase[] = [];
  for (const group of groups) {
    const pick = chosen.get(group.category);
    const pinned = request.pins[group.category] !== undefined && group.options.length === 1 && group.options[0]!.product.id === request.pins[group.category];
    const replaces = group.replaces
      ? { inventoryId: group.replaces.item.id, daysLeft: group.replaces.assessment.daysLeft }
      : null;
    const label = categoryLabel(group.category);

    if (pick) {
      const top = group.options[0]!;
      const reasons: string[] = [];
      if (pinned) reasons.push("You chose this one.");
      if (group.replaces) {
        const days = group.replaces.assessment.daysLeft;
        reasons.push(
          `Your ${group.replaces.item.product.name} is running low${days !== null ? ` (about ${days} day${days === 1 ? "" : "s"} left)` : ""}.`,
        );
        if (pick.product.id === group.replaces.item.product.id) reasons.push("It's the same product you're using now.");
      }
      if (top.score.total > pick.score.total && !pinned) {
        // Say why the closest match lost: it's always the budget or the active limit.
        const swapTotal = upfrontPaise - pick.cost!.upfrontPaise + top.cost!.upfrontPaise;
        const activeOf = (o: ScoredProduct) => (o.strongActives.length > 0 ? 1 : 0);
        if (swapTotal > effectiveCap) {
          reasons.push(
            `The closest match, ${top.product.name} (${money(top.cost!.upfrontPaise)}), would take your plan to ${money(swapTotal)}, over your ${money(effectiveCap)} ${usedFlex ? "flexible limit" : "budget"}.`,
          );
        } else if (chosenActives - activeOf(pick) + activeOf(top) > activeLimit) {
          reasons.push(
            `The closest match, ${top.product.name}, would put more than ${activeLimit} leave-on product${activeLimit === 1 ? "" : "s"} with strong actives in your routine.`,
          );
        }
      }
      unranked.push({
        category: group.category,
        tier: group.tier,
        fitsBudget: true,
        shortfallPaise: null,
        candidate: pick,
        explanation: explainScored(pick, `The best fit for your ${label} step within your budget.`, { reasons }),
        replaces,
        pinned,
      });
      continue;
    }

    // Not selected: recommend the best option for later and say exactly why it waits.
    const best = group.options[0]!;
    // Optional extras never use the flexible allowance, so they're measured against the budget itself.
    const flexApplies = usedFlex && group.tier !== "optional";
    const cap = flexApplies ? ceilingPaise : budgetPaise;
    const left = Math.max(0, cap - upfrontPaise);
    const limitName = flexApplies ? "flexible limit" : "budget";
    const cheapest = group.options.reduce((a, b) => (b.cost!.upfrontPaise < a.cost!.upfrontPaise ? b : a));
    const reasons: string[] = [];
    let shortfall: number | null = null;
    if (cheapest.cost!.upfrontPaise > cap) {
      reasons.push(
        `The most affordable suitable ${label} costs ${money(cheapest.cost!.upfrontPaise)}, more than your ${money(cap)} ${limitName}.`,
      );
      shortfall = best.cost!.upfrontPaise - left;
    } else if (cheapest.cost!.upfrontPaise > left) {
      reasons.push(
        `After the items above, ${money(left)} is left ${flexApplies ? "of your flexible limit" : "this month"}; the most affordable suitable ${label} costs ${money(cheapest.cost!.upfrontPaise)}.`,
      );
      shortfall = best.cost!.upfrontPaise - left;
    } else {
      reasons.push(`Adding it would put more than ${activeLimit} leave-on product${activeLimit === 1 ? "" : "s"} with strong actives in your routine.`);
    }
    if (group.replaces) {
      reasons.push(`Your ${group.replaces.item.product.name} is running low, so plan to replace it soon.`);
    }
    if (best !== cheapest && cheapest.cost!.upfrontPaise <= cap) {
      reasons.push(`A cheaper suitable option is ${cheapest.product.name} at ${money(cheapest.cost!.upfrontPaise)}.`);
    }
    unranked.push({
      category: group.category,
      tier: group.tier,
      fitsBudget: false,
      shortfallPaise: shortfall,
      candidate: best,
      explanation: explainScored(best, `Our top pick for your ${label} step.`, { reasons }),
      replaces,
      pinned,
    });
  }

  const purchases: PurchaseItem[] = prioritise(unranked, config.categoryOrder, budgetPaise);

  for (const p of [...purchases, ...[...routineOwned.values()].map((o) => ({ candidate: o.scored }))]) {
    if (p.candidate.price?.freshness === "outdated") outdatedCount++;
    if (p.candidate.certainty.unconfirmed.length > 0) {
      unconfirmedCount++;
      p.candidate.certainty.unconfirmed.forEach((f) => unconfirmedFamilies.add(f));
    }
  }
  if (outdatedCount > 0) warnings.push({ kind: "outdated-prices", count: outdatedCount });
  if (unconfirmedCount > 0) warnings.push({ kind: "incomplete-ingredients", count: unconfirmedCount, families: [...unconfirmedFamilies] });
  if (usedFlex) warnings.push({ kind: "flex-used", overspendPaise: Math.max(0, upfrontPaise - budgetPaise) });

  for (const category of config.categoryOrder) {
    if (routineOwned.has(category)) continue;
    if (chosen.has(category)) outcomes.set(category, { kind: "purchase" });
    else if (groupTier.has(category) && outcomes.get(category)?.kind !== "no-candidates") {
      outcomes.set(category, { kind: "deferred" });
    }
  }

  // ── 6. Owned routine items ───────────────────────────────
  const owned: OwnedRoutineItem[] = config.categoryOrder.flatMap((category) => {
    const o = routineOwned.get(category);
    if (!o) return [];
    const reasons: string[] = ["You already own it, so there's nothing to buy for this step."];
    if (o.assessment.state === "running-low") {
      reasons.push(
        o.assessment.basis === "purchase-date"
          ? "Going by when you bought it, it may be nearly finished. Update how much is left for a better estimate."
          : "It's running low.",
      );
    }
    const explanation: Explanation = explainScored(o.scored, "Already in your collection.", { reasons });
    return [
      {
        inventoryId: o.item.id,
        category,
        product: o.scored.product,
        assessment: o.assessment,
        score: o.scored.score,
        cost: o.scored.cost,
        explanation,
      },
    ];
  });

  // ── 7. Alternatives and category reports ─────────────────
  const categories: CategoryReport[] = config.categoryOrder.map((category) => {
    const stats = categoryStats.get(category);
    const group = groups.find((g) => g.category === category);
    const current = chosen.get(category);
    // The product shown for this step: the pick, or the one we suggest buying later.
    const shown = current ?? purchases.find((p) => p.category === category)?.candidate;
    const alternatives: Alternative[] = [];
    if (group) {
      const pool = request.pins[category] ? allOptionsFor(category) : group.options;
      for (const alt of pool) {
        if (shown && alt.product.id === shown.product.id) continue;
        if (alternatives.length >= config.maxAlternatives) break;
        const altCost = alt.cost!.upfrontPaise;
        const total = upfrontPaise - (current?.cost?.upfrontPaise ?? 0) + altCost;
        const fit = total <= budgetPaise ? "within-budget" : total <= ceilingPaise && group.tier !== "optional" ? "within-flex" : "over-budget";
        const delta = shown ? altCost - shown.cost!.upfrontPaise : null;
        const reasons: string[] = [];
        if (delta !== null && delta !== 0) reasons.push(`${money(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than the current suggestion.`);
        if (fit === "over-budget") reasons.push(`Swapping it in would take your plan to ${money(total)}.`);
        alternatives.push({
          candidate: alt,
          deltaPaise: delta,
          totalIfSwappedPaise: total,
          fit,
          explanation: explainScored(alt, `Another ${categoryLabel(category)} that fits your profile.`, { reasons }),
        });
      }
    }
    const outcome = outcomes.get(category) ?? { kind: "skipped" };
    const notes = [...(stats?.notes ?? [])];
    if (outcome.kind === "no-candidates") {
      notes.push(
        `We couldn't find a ${categoryLabel(category)} that fits: ${listFormat(
          outcome.topReasons.map((r) => `${r.count} ${r.count === 1 ? "product" : "products"} ${singularise(r.reason, r.count)}`),
        )}.`,
      );
    }
    return {
      category,
      core: config.coreCategories.includes(category),
      outcome,
      unusedOwned: unusedOwned.get(category) ?? [],
      considered: stats?.considered ?? 0,
      excluded: stats?.excluded ?? 0,
      alternatives,
      notes,
    };
  });

  // When a pin narrows a group to one option, alternatives still list the other matches.
  function allOptionsFor(category: CategoryValue): ScoredProduct[] {
    const tier = groupTier.get(category);
    const eligible = input.catalogue
      .filter((p) => p.category === category && hardExclusions(p, { profile, config, now }).length === 0)
      .map((p) => score(p));
    return preferenceFilter(eligible)
      .kept.filter((o) => tier !== "optional" || o.score.total > 0)
      .sort((a, b) => b.score.total - a.score.total || a.cost!.upfrontPaise - b.cost!.upfrontPaise || a.product.slug.localeCompare(b.product.slug));
  }

  // ── 8. Schedule ──────────────────────────────────────────
  const familiesOf = (id: string): string[] => {
    const product = input.catalogue.find((p) => p.id === id) ?? input.inventory.find((i) => i.product.id === id)?.product;
    return product ? [...familyEvidence(product).present.keys()] : [];
  };
  const scheduleInputs: ScheduleInput[] = [];
  for (const category of config.categoryOrder) {
    const o = routineOwned.get(category);
    if (o) {
      scheduleInputs.push({
        step: { category, source: "owned", productId: o.item.product.id, name: o.item.product.name, brandName: o.item.product.brandName, inventoryId: o.item.id },
        families: familiesOf(o.item.product.id),
      });
      continue;
    }
    const purchase = purchases.find((p) => p.category === category);
    if (!purchase) continue;
    const source = !purchase.fitsBudget ? "deferred" : purchase.tier === "optional" ? "optional" : "buy";
    scheduleInputs.push({
      step: { category, source, productId: purchase.candidate.product.id, name: purchase.candidate.product.name, brandName: purchase.candidate.product.brandName, inventoryId: null },
      families: familiesOf(purchase.candidate.product.id),
    });
  }
  const schedule = buildSchedule(scheduleInputs, chosenActives);

  // ── 9. Budget summary ────────────────────────────────────
  const optionalPaise = purchases.filter((p) => p.fitsBudget && p.tier === "optional").reduce((s, p) => s + p.candidate.cost!.upfrontPaise, 0);
  let monthlyRoutinePaise = 0;
  let unpricedItems = 0;
  for (const o of owned) {
    if (o.cost) monthlyRoutinePaise += o.cost.monthlyPaise;
    else unpricedItems++;
  }
  for (const p of purchases) {
    if (p.fitsBudget && p.tier !== "replacement") monthlyRoutinePaise += p.candidate.cost!.monthlyPaise;
  }

  const essentialGroups = groups.filter((g) => g.tier === "essential");
  const essentialsMinimumPaise =
    essentialGroups.length === 0
      ? null
      : essentialGroups.reduce((sum, g) => sum + Math.min(...g.options.map((o) => o.cost!.upfrontPaise)), 0);
  const essentialGaps = config.coreCategories.filter((c) => groupTier.get(c) === "essential");
  const coveredEssentials = essentialGaps.filter((c) => chosen.has(c)).length;
  const missingNoCandidates = essentialGaps.filter((c) => outcomes.get(c)?.kind === "no-candidates");

  const limitations: string[] = [];
  if (coveredEssentials < essentialGroups.length) {
    limitations.push(
      `Your ${money(budgetPaise)} budget covers ${coveredEssentials} of the ${essentialGroups.length} essential step${essentialGroups.length === 1 ? "" : "s"} you need this month. Covering all of them would need at least ${money(essentialsMinimumPaise!)}${ceilingPaise > budgetPaise && essentialsMinimumPaise! > ceilingPaise ? `, more than your flexible limit of ${money(ceilingPaise)}` : ""}.`,
    );
  }
  if (missingNoCandidates.length > 0) {
    limitations.push(
      `We couldn't find a ${listFormat(missingNoCandidates.map(categoryLabel), "disjunction")} in our catalogue that meets your answers. See the notes for that step.`,
    );
  }
  if (usedFlex) {
    limitations.push(`This plan uses ${money(upfrontPaise - budgetPaise)} of your flexible allowance to cover your essential steps.`);
  }

  return {
    engineVersion: config.version,
    generatedAt: now.toISOString(),
    request,
    purchases,
    owned,
    categories,
    schedule,
    budget: {
      budgetPaise,
      mode: budget.mode,
      flexPercent: budget.mode === "FLEXIBLE" ? budget.flexPercent : 0,
      ceilingPaise,
      upfrontPaise,
      optionalPaise,
      remainingPaise: budgetPaise - upfrontPaise,
      overspendPaise: Math.max(0, upfrontPaise - budgetPaise),
      monthlyRoutinePaise,
      unpricedItems,
      essentialsMinimumPaise,
      limitation: limitations.length > 0 ? limitations.join(" ") : null,
    },
    warnings,
    weights: { ...config.weights },
    optimiser: { states: run.states, unitPaise: run.unitPaise, usedFlex, exact: run.exact },
  };
}

function singularise(kind: ExclusionReason["kind"], count: number): string {
  const text: Record<ExclusionReason["kind"], [string, string]> = {
    "contains-avoided": ["contains an ingredient you avoid", "contain an ingredient you avoid"],
    "skin-mismatch": ["is described for other skin types", "are described for other skin types"],
    "no-verified-price": ["has no verified price", "have no verified price"],
    "outdated-price": ["has an outdated price", "have an outdated price"],
    "low-spf": ["has SPF below 30", "have SPF below 30"],
    "no-concern-match": ["doesn't target your concerns", "don't target your concerns"],
    preference: ["meets fewer of your preferences", "meet fewer of your preferences"],
    "not-public": ["isn't in the public catalogue", "aren't in the public catalogue"],
  };
  return text[kind][count === 1 ? 0 : 1];
}
