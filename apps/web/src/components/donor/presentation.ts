import { formatAmount, type DonorIndicator } from "@nirman/shared";

const numberFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 });
const percentFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

export function formatIndicator(value: string): string {
  return numberFormat.format(Number(value));
}

export function formatDonorMoney(value: string, currency: string): string {
  const amount = formatAmount(value);
  return currency === "INR" ? `₹${amount}` : `${currency} ${amount}`;
}

export function percentOfTarget(indicator: DonorIndicator): number | null {
  const target = Number(indicator.target);
  if (!indicator.provenance.verifiedOn || !(target > 0)) return null;
  const percent = (Number(indicator.achieved) / target) * 100;
  return Number.isFinite(percent) ? percent : null;
}

export function formatPercent(percent: number): string {
  return `${percentFormat.format(percent)}%`;
}

export function progressWidth(percent: number): string {
  return `${Math.min(100, Math.max(0, percent))}%`;
}
