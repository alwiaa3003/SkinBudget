import type { Db } from "@/lib/db";

export const EXPORT_FORMAT_VERSION = 1;

export interface AccountOverview {
  createdAt: Date;
  /** Sign-in methods linked to the account, e.g. "credential" (email + password) or "google". */
  providers: string[];
  hasPassword: boolean;
  counts: { profile: boolean; budget: boolean; inventory: number; submittedProducts: number; routines: number };
}

export async function getAccountOverview(db: Db, userId: string): Promise<AccountOverview | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      createdAt: true,
      accounts: { select: { providerId: true } },
      skinProfile: { select: { id: true } },
      budget: { select: { id: true } },
      _count: { select: { inventory: true, createdProducts: true, routines: true } },
    },
  });
  if (!user) return null;
  const providers = [...new Set(user.accounts.map((a) => a.providerId))];
  return {
    createdAt: user.createdAt,
    providers,
    hasPassword: providers.includes("credential"),
    counts: {
      profile: Boolean(user.skinProfile),
      budget: Boolean(user.budget),
      inventory: user._count.inventory,
      submittedProducts: user._count.createdProducts,
      routines: user._count.routines,
    },
  };
}

/**
 * Everything SkinBudget stores about one person, in a portable JSON shape.
 * Deliberately excludes secrets and internals: password hashes, OAuth tokens,
 * session tokens, IP addresses and user agents are never exported.
 */
export async function exportUserData(db: Db, userId: string, now = new Date()) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      isAnonymous: true,
      createdAt: true,
      updatedAt: true,
      accounts: { select: { providerId: true, createdAt: true } },
      skinProfile: {
        select: {
          skinType: true,
          concerns: true,
          sensitivities: true,
          excludedIngredients: true,
          preferredIngredients: true,
          productPreferences: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      budget: { select: { monthlyBudgetPaise: true, mode: true, flexPercent: true, updatedAt: true } },
      inventory: {
        select: {
          percentRemaining: true,
          purchaseDate: true,
          estimatedUsageDays: true,
          createdAt: true,
          product: { select: { slug: true, name: true, category: true, customBrandName: true, brand: { select: { name: true } } } },
        },
        orderBy: { createdAt: "asc" },
      },
      createdProducts: {
        select: {
          name: true,
          category: true,
          sizeValue: true,
          sizeUnit: true,
          description: true,
          createdAt: true,
          customBrandName: true,
          brand: { select: { name: true } },
          prices: { select: { pricePaise: true, source: true, verifiedAt: true, createdAt: true } },
        },
      },
      routines: {
        select: {
          createdAt: true,
          budgetPaise: true,
          budgetMode: true,
          totalPurchaseCostPaise: true,
          estimatedMonthlyCostPaise: true,
          items: {
            select: {
              category: true,
              status: true,
              priority: true,
              pricePaise: true,
              explanation: true,
              product: { select: { slug: true, name: true } },
            },
            orderBy: { priority: "asc" },
          },
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!user) return null;

  const isGuest = Boolean(user.isAnonymous);
  return {
    format: "skinbudget-export",
    version: EXPORT_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    note: "Amounts ending in 'Paise' are in paise: divide by 100 for rupees.",
    account: {
      name: isGuest ? null : user.name,
      email: isGuest ? null : user.email,
      isGuest,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      signInMethods: user.accounts.map((a) => ({ method: a.providerId, linkedAt: a.createdAt })),
    },
    skinProfile: user.skinProfile,
    budget: user.budget,
    inventory: user.inventory.map(({ product, ...entry }) => ({
      ...entry,
      product: {
        slug: product.customBrandName ? null : product.slug,
        brand: product.customBrandName ?? product.brand.name,
        name: product.name,
        category: product.category,
      },
    })),
    submittedProducts: user.createdProducts.map(({ brand, customBrandName, ...product }) => ({
      ...product,
      brand: customBrandName ?? brand.name,
    })),
    routines: user.routines,
  };
}

export type UserDataExport = NonNullable<Awaited<ReturnType<typeof exportUserData>>>;
