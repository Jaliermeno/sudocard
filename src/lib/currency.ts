import { CurrencyCode } from "@/types/allocation";

export interface CurrencyOption {
  code: CurrencyCode;
  label: string;
  symbol: string;
  stripeCode: string; // ISO-4217 lowercase code for Stripe API
  defaultVerificationAmount: number; // ~$1.00 equivalent (above Stripe's $0.50 minimum)
  verificationPresets: number[];
  presets: number[];
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  {
    code: "NGN",
    label: "NGN (₦) - Nigerian Naira",
    symbol: "₦",
    stripeCode: "ngn",
    defaultVerificationAmount: 1600, // ~$1.00 USD equivalent
    verificationPresets: [1000, 1600, 2000, 2500],
    presets: [5000, 10000, 25000, 50000, 100000],
  },
  {
    code: "USD",
    label: "USD ($) - US Dollar",
    symbol: "$",
    stripeCode: "usd",
    defaultVerificationAmount: 1,
    verificationPresets: [1, 2, 5, 10],
    presets: [50, 100, 250, 500, 1000],
  },
  {
    code: "GBP",
    label: "GBP (£) - British Pound",
    symbol: "£",
    stripeCode: "gbp",
    defaultVerificationAmount: 1,
    verificationPresets: [1, 2, 5, 10],
    presets: [50, 100, 250, 500, 1000],
  },
  {
    code: "EUR",
    label: "EUR (€) - Euro",
    symbol: "€",
    stripeCode: "eur",
    defaultVerificationAmount: 1,
    verificationPresets: [1, 2, 5, 10],
    presets: [50, 100, 250, 500, 1000],
  },
  {
    code: "UAE",
    label: "UAE (AED) - UAE Dirham",
    symbol: "AED ",
    stripeCode: "aed",
    defaultVerificationAmount: 4, // ~$1.09 USD equivalent in AED
    verificationPresets: [4, 10, 20, 50],
    presets: [100, 250, 500, 1000, 2500],
  },
];

export function normalizeCurrency(code?: string | null): CurrencyCode {
  const upper = (code || "NGN").toUpperCase();
  if (upper === "UAW" || upper === "AED" || upper === "UAE") {
    return "UAE";
  }
  if (
    upper === "NGN" ||
    upper === "USD" ||
    upper === "GBP" ||
    upper === "EUR"
  ) {
    return upper as CurrencyCode;
  }
  return "NGN";
}

export function getCurrencyOption(code?: string | null): CurrencyOption {
  const norm = normalizeCurrency(code);
  return (
    SUPPORTED_CURRENCIES.find((c) => c.code === norm) || SUPPORTED_CURRENCIES[0]
  );
}

export function getCurrencySymbol(code?: string | null): string {
  return getCurrencyOption(code).symbol;
}

export function toStripeCurrency(code?: string | null): string {
  return getCurrencyOption(code).stripeCode;
}

export function formatMoney(
  amount: number | undefined | null,
  code?: string | null
): string {
  const opt = getCurrencyOption(code);
  const safeAmount = Number(amount) || 0;
  return `${opt.symbol}${safeAmount.toLocaleString()}`;
}
