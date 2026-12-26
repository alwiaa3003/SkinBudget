import type { CategoryValue } from "@/lib/vocabulary";
import { resolveConfig, type EngineConfig } from "@/lib/engine/config";
import { median, unitPricePaise } from "@/lib/engine/costs";
import { hardExclusions } from "@/lib/engine/filter";
import { scoreProduct, type ScoredResult } from "@/lib/engine/score";
import type { EngineProduct, EngineProfile, ExclusionReason } from "@/lib/engine/types";

export interface ProductFit {
  scored: ScoredResult;
  excluded: ExclusionReason[];
}

export function categoryMedianUnitPaise(category: CategoryValue, catalogue: EngineProduct[]): number | null {
  return median(
    catalogue
      .filter((c) => c.category === category && c.price && c.verificationStatus !== "USER_SUBMITTED")
      .map((c) => unitPricePaise(c.price!.pricePaise, c.sizeValue)),
  );
}

export function assessProductFit(
  product: EngineProduct,
  ctx: { catalogue: EngineProduct[]; profile: EngineProfile; budgetPaise: number; now: Date; config?: EngineConfig },
): ProductFit {
  const config = ctx.config ?? resolveConfig();
  return {
    scored: scoreProduct(product, {
      profile: ctx.profile,
      budgetPaise: ctx.budgetPaise,
      medianUnitPaise: categoryMedianUnitPaise(product.category, ctx.catalogue),
      config,
      now: ctx.now,
    }),
    excluded: hardExclusions(product, { profile: ctx.profile, config, now: ctx.now }),
  };
}
