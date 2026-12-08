export function formatGradeNumber(grade: number): string {
  return Number.isInteger(grade) ? String(grade) : String(grade);
}

export function formatMoney(amount: number, currency = "USD"): string {
  if (currency === "USD") {
    return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
  }
  return `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

/** Format an instant in America/New_York. Returns null when the input is not a date. */
export function formatEt(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}
