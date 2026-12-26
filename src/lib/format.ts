const inrWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const inrPrecise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(paise: number): string {
  if (!Number.isFinite(paise)) throw new RangeError("paise must be a finite number");
  return paise % 100 === 0 ? inrWhole.format(paise / 100) : inrPrecise.format(paise / 100);
}

export function formatINREstimate(paise: number): string {
  if (!Number.isFinite(paise)) throw new RangeError("paise must be a finite number");
  if (paise > 0 && paise < 50) return "under ₹1";
  return inrWhole.format(Math.round(paise / 100));
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function formatSize(value: number, unit: "ML" | "G"): string {
  return `${value} ${unit === "ML" ? "ml" : "g"}`;
}

export function formatUnitPrice(paise: number, sizeValue: number, unit: "ML" | "G"): string | null {
  if (sizeValue <= 0) return null;
  const perUnitPaise = paise / sizeValue;
  return `${inrPrecise.format(perUnitPaise / 100)} / ${unit === "ML" ? "ml" : "g"}`;
}

const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function formatDate(date: Date): string {
  return dateFormat.format(date);
}
