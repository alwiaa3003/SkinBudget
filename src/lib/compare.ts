/** Shared by the compare page (server) and its picker (client). */
export const MAX_COMPARE = 4;

const ID_PATTERN = /^[a-z0-9-]{1,64}$/i;

/** Product ids from `?ids=a,b,c`: trimmed, well-formed, de-duplicated, at most MAX_COMPARE. */
export function parseCompareIds(raw: string | string[] | undefined): string[] {
  const value = Array.isArray(raw) ? raw.join(",") : (raw ?? "");
  const ids = value
    .split(",")
    .map((s) => s.trim())
    .filter((s) => ID_PATTERN.test(s));
  return [...new Set(ids)].slice(0, MAX_COMPARE);
}

export function compareHref(ids: readonly string[]): string {
  return ids.length > 0 ? `/compare?ids=${ids.join(",")}` : "/compare";
}
