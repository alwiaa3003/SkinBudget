/**
 * Compile-time guard: fails `npm run typecheck` if the shared vocabulary and the Prisma
 * enums ever drift apart. Contains no runtime code.
 */
import type { Concern, ProductCategory, SkinType } from "@/generated/prisma/enums";
import type { CategoryValue, ConcernValue, SkinTypeValue } from "@/lib/vocabulary";

type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;

export type VocabularyMatchesSchema = [
  Assert<Equal<SkinType, SkinTypeValue>>,
  Assert<Equal<Concern, ConcernValue>>,
  Assert<Equal<ProductCategory, CategoryValue>>,
];
