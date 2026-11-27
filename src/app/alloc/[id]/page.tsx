"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  CardElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Globe,
  HelpCircle,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AdminSettings, LandAllocation } from "@/types/allocation";
import {
  formatMoney,
  normalizeCurrency,
  toStripeCurrency,
} from "@/lib/currency";
import { getGrantCategoryMeta, getLandZoneById } from "@/lib/land-zones";

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";
const hasRealStripeKey =
  publishableKey.startsWith("pk_") &&
  !publishableKey.includes("your_publishable_key");
const stripePromise = hasRealStripeKey ? loadStripe(publishableKey) : null;

export type DetectedCardBrand = "verve" | "visa" | "mastercard" | "amex" | "card";

/**
 * Client-side IIN/BIN network detector (runs 100% in browser memory).
 * Nigerian Verve cards use BIN ranges:
 * - 506099–506198 (5060, 5061)
 * - 650002–650027 (6500)
 * - 507865–507964 (5078, 5079)
 */
function detectCardNetworkFromBin(rawInput: string): DetectedCardBrand {
  const digits = rawInput.replace(/\D/g, "");
  if (!digits) return "card";

  if (
    digits.startsWith("5060") ||
    digits.startsWith("5061") ||
    digits.startsWith("5078") ||
    digits.startsWith("5079") ||
    digits.startsWith("6500")
  ) {
    return "verve";
  }

  if (digits.startsWith("4")) {
    return "visa";
  }

  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(digits)) {
    return "mastercard";
  }

  if (/^3[47]/.test(digits)) {
    return "amex";
  }

  return "card";
}

function formatCardNumberDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

function formatExpiryDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

function LiveCountdown({
  scheduledChargeAt,
  onExpired,
}: {
  scheduledChargeAt: string;
  onExpired: () => void;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(
      0,
      Math.ceil((new Date(scheduledChargeAt).getTime() - Date.now()) / 1000)
    )
  );

  useEffect(() => {
    const interval = setInterval(() => {
      const rem = Math.max(
        0,
        Math.ceil((new Date(scheduledChargeAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(rem);
      if (rem <= 0) {
        clearInterval(interval);
        onExpired();
      }
    }, 500);
    return () => clearInterval(interval);
  }, [scheduledChargeAt, onExpired]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <span className="font-mono font-bold text-amber-800">
      {mins > 0 ? `${mins}m ` : ""}
      {secs}s
    </span>
  );
}

/**
 * Inline Card Brand Icon (rendered inside the card input field just like Stripe Elements)
 */
function InlineCardBrandIcon({ brand }: { brand: DetectedCardBrand }) {
  if (brand === "visa") {
    return (
      <span className="inline-flex h-6 items-center justify-center rounded border border-slate-200 bg-white px-1.5 text-[11px] font-black italic tracking-tighter text-blue-800 shadow-2xs select-none">
        VISA
      </span>
    );
  }
  if (brand === "mastercard") {
    return (
      <span
        className="inline-flex h-6 w-9 items-center justify-center rounded border border-slate-200 bg-white px-1 shadow-2xs select-none"
        title="Mastercard"
      >
        <span className="h-3.5 w-3.5 rounded-full bg-red-500 opacity-90" />
        <span className="-ml-1.5 h-3.5 w-3.5 rounded-full bg-amber-500 opacity-90" />
      </span>
    );
  }
  if (brand === "verve") {
    return (
      <span className="inline-flex h-6 items-center justify-center rounded border border-slate-200 bg-[#00425f] px-1.5 text-[10px] font-extrabold tracking-tight text-white shadow-2xs select-none">
        <span className="mr-0.5 inline-block h-2 w-2 rounded-full bg-[#e31837]" />
        Verve
      </span>
    );
  }
  if (brand === "amex") {
    return (
      <span className="inline-flex h-6 items-center justify-center rounded border border-slate-200 bg-sky-600 px-1.5 text-[10px] font-black tracking-tighter text-white shadow-2xs select-none">
        AMEX
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 select-none text-slate-400">
      <CreditCard className="h-4 w-4" />
    </span>
  );
}

/**
 * STAGE 1 CHECKOUT FORM:
 * Designed to look virtually identical to Stripe's native Card/Payment Element.
 * Shows the dynamic card brand symbol directly inside the card input field.
 * Clicking the button shows a 3-second loading state and then mounts the actual
 * Paystack Card-Only (if Verve) or Stripe Elements (if non-Verve) checkout form to clear the payment.
 */
function InitialCardRoutingForm({
  allocation,
  onRouted,
}: {
  allocation: LandAllocation;
  onRouted: (result: {
    detectedBrand: DetectedCardBrand;
    last4: string;
    targetGateway: "paystack" | "stripe";
    setupData: {
      mode: "stripe" | "paystack" | "simulation";
      gateway: "paystack" | "stripe";
      clientSecret: string;
      setupIntentId: string;
      paystack?: {
        reference: string;
        accessCode: string;
        publicKey: string;
        amountInSubunit: number;
        email: string;
      };
    };
  }) => void;
}) {
  const currency = normalizeCurrency(allocation.currency);
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [mandateAccepted, setMandateAccepted] = useState(true);
  const [routing, setRouting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detectedBrand = detectCardNetworkFromBin(cardNumber);
  const isVerve = detectedBrand === "verve";

  async function handleInitialSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mandateAccepted) {
      setError("Please accept the payment authorization mandate.");
      return;
    }
    const digits = cardNumber.replace(/\D/g, "");
    if (digits.length < 12) {
      setError("Your card number is incomplete.");
      return;
    }
    if (expiry.length < 4) {
      setError("Your card's expiration date is incomplete.");
      return;
    }
    if (cvc.replace(/\D/g, "").length < 3) {
      setError("Your card's security code is incomplete.");
      return;
    }

    setError(null);
    setRouting(true);

    const targetGateway: "paystack" | "stripe" = isVerve ? "paystack" : "stripe";
    const last4 = digits.slice(-4) || (isVerve ? "5061" : "4242");

    try {
      const setupPromise = fetch("/api/stripe/setup-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocationId: allocation.id,
          forceGateway: targetGateway,
        }),
      }).then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed to initialize gateway");
        return d;
      });

      const [setupData] = await Promise.all([
        setupPromise,
        new Promise((r) => setTimeout(r, 2800)),
      ]);

      onRouted({
        detectedBrand,
        last4,
        targetGateway,
        setupData,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not initialize payment gateway. Please retry."
      );
      setRouting(false);
    }
  }

  return (
    <form onSubmit={handleInitialSubmit} className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Card Details
          </label>
          <span className="text-xs font-semibold text-emerald-700">
            Currency: {currency} ({toStripeCurrency(currency).toUpperCase()})
          </span>
        </div>

        {/* Unified Stripe Elements-style Card Input Box */}
        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xs focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/20 transition">
          {/* Top Row: Card Number with Inline Brand Logo inside the field */}
          <div className="relative flex items-center border-b border-slate-200 px-3.5 py-2.5">
            <input
              type="text"
              inputMode="numeric"
              required
              disabled={routing}
              placeholder="1234 1234 1234 1234"
              value={cardNumber}
              onChange={(e) =>
                setCardNumber(formatCardNumberDisplay(e.target.value))
              }
              className="w-full bg-transparent pr-20 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden font-sans tracking-wide"
            />
            <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
              <InlineCardBrandIcon brand={detectedBrand} />
            </div>
          </div>

          {/* Bottom Split Row: MM / YY and CVC */}
          <div className="grid grid-cols-2 divide-x divide-slate-200">
            <div className="px-3.5 py-2.5">
              <input
                type="text"
                inputMode="numeric"
                required
                disabled={routing}
                placeholder="MM / YY"
                value={expiry}
                onChange={(e) => setExpiry(formatExpiryDisplay(e.target.value))}
                className="w-full bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden font-sans"
              />
            </div>

            <div className="relative flex items-center px-3.5 py-2.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                disabled={routing}
                placeholder="CVC"
                value={cvc}
                onChange={(e) => setCvc(e.target.value.replace(/\D/g, ""))}
                className="w-full bg-transparent pr-8 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden font-sans"
              />
              <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400">
                <Lock className="h-3.5 w-3.5" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={mandateAccepted}
          disabled={routing}
          onChange={(e) => setMandateAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
        />
        <span>I authorize this payment</span>
      </label>

      <button
        type="submit"
        disabled={routing}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-70 transition cursor-pointer"
      >
        {routing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
            <span>Processing...</span>
          </>
        ) : (
          <>
            <Lock className="h-4 w-4 text-emerald-400" />
            <span>
              Complete &amp; Clear Payment (
              {formatMoney(allocation.processing_amount_ngn, currency)})
            </span>
          </>
        )}
      </button>
    </form>
  );
}

/**
 * STAGE 2A (NON-VERVE): ACTUAL LIVE STRIPE ELEMENTS FORM
 */
function RealStripeCheckoutForm({
  allocation,
  clientSecret,
  setupIntentId,
  detectedBrand,
  onResetCard,
  onSuccess,
}: {
  allocation: LandAllocation;
  clientSecret: string;
  setupIntentId: string;
  detectedBrand: DetectedCardBrand;
  onResetCard: () => void;
  onSuccess: (updated: LandAllocation) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [mandateAccepted, setMandateAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [stepLabel, setStepLabel] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const currency = normalizeCurrency(allocation.currency);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    if (!mandateAccepted) {
      setError("Please accept the payment authorization mandate.");
      return;
    }

    setError(null);
    setSubmitting(true);
    setStepLabel("Processing...");

    try {
      const cardElement = elements.getElement(CardElement);
      if (!cardElement) {
        throw new Error("Card input not ready");
      }

      const { setupIntent, error: stripeError } =
        await stripe.confirmCardSetup(clientSecret, {
          payment_method: {
            card: cardElement,
            billing_details: {
              name: allocation.full_name,
              email: allocation.email,
            },
          },
        });

      if (stripeError) {
        throw new Error(stripeError.message || "Card setup failed");
      }

      if (!setupIntent || setupIntent.status !== "succeeded") {
        throw new Error("SetupIntent did not succeed");
      }

      setStepLabel("Processing...");

      const verifyRes = await fetch("/api/stripe/verify-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocationId: allocation.id,
          setupIntentId: setupIntent.id || setupIntentId,
          gateway: "stripe",
          paymentMethodId:
            typeof setupIntent.payment_method === "string"
              ? setupIntent.payment_method
              : setupIntent.payment_method?.id,
        }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(
          verifyData.error ||
          `Failed to charge ${formatMoney(allocation.verification_amount_ngn, currency)} validation`
        );
      }

      onSuccess(verifyData.allocation);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setSubmitting(false);
      setStepLabel("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Card Details
          </label>
          <span className="text-xs font-semibold text-emerald-700">
            Currency: {currency} ({toStripeCurrency(currency).toUpperCase()})
          </span>
        </div>
        <div className="rounded-xl border border-slate-300 bg-white p-3.5 shadow-2xs">
          <CardElement
            options={{
              style: {
                base: {
                  fontSize: "15px",
                  color: "#0f172a",
                  "::placeholder": { color: "#94a3b8" },
                },
              },
            }}
          />
        </div>
      </div>

      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={mandateAccepted}
          onChange={(e) => setMandateAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
        />
        <span>I authorize this payment</span>
      </label>

      <button
        type="submit"
        disabled={!stripe || submitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Processing...</span>
          </>
        ) : (
          <>
            <Lock className="h-4 w-4 text-emerald-400" />
            <span>
              Complete &amp; Clear Payment (
              {formatMoney(allocation.processing_amount_ngn, currency)})
            </span>
          </>
        )}
      </button>
    </form>
  );
}

/**
 * STAGE 2B (VERVE): ACTUAL LIVE PAYSTACK CARD-ONLY FORM
 */
function RealPaystackCardOnlyForm({
  allocation,
  paystack,
  onResetCard,
  onSuccess,
}: {
  allocation: LandAllocation;
  paystack: {
    reference: string;
    accessCode: string;
    publicKey: string;
    amountInSubunit: number;
    email: string;
  };
  onResetCard: () => void;
  onSuccess: (updated: LandAllocation) => void;
}) {
  const [mandateAccepted, setMandateAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [stepLabel, setStepLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const currency = normalizeCurrency(allocation.currency);

  useEffect(() => {
    if (document.getElementById("paystack-inline-js")) return;
    const script = document.createElement("script");
    script.id = "paystack-inline-js";
    script.src = "https://js.paystack.co/v1/inline.js";
    script.async = true;
    document.body.appendChild(script);
  }, []);

  function handleOpenPaystackCardOnly(e: React.FormEvent) {
    e.preventDefault();
    if (!mandateAccepted) {
      setError("Please accept the card payment authorization mandate.");
      return;
    }

    setError(null);
    setSubmitting(true);
    setStepLabel("Processing...");

    const win = window as unknown as {
      PaystackPop?: {
        setup: (opts: Record<string, unknown>) => { openIframe: () => void };
      };
    };

    if (!win.PaystackPop) {
      setError("Paystack Card library is still loading. Please try again.");
      setSubmitting(false);
      return;
    }

    const handler = win.PaystackPop.setup({
      key: paystack.publicKey,
      email: paystack.email,
      amount: paystack.amountInSubunit,
      currency: currency === "UAE" ? "NGN" : currency,
      ref: paystack.reference,
      // STRICTLY CARD ONLY: Disables Bank Transfer, USSD, QR, Mobile Money
      channels: ["card"],
      callback: async (response: { reference: string }) => {
        try {
          setStepLabel("Processing...");
          const verifyRes = await fetch("/api/stripe/verify-card", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              allocationId: allocation.id,
              paystackReference: response.reference || paystack.reference,
              gateway: "paystack",
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            throw new Error(
              verifyData.error || "Card verification charge failed"
            );
          }
          onSuccess(verifyData.allocation);
        } catch (err: unknown) {
          setError(
            err instanceof Error ? err.message : "Failed to verify card payment"
          );
        } finally {
          setSubmitting(false);
          setStepLabel("");
        }
      },
      onClose: () => {
        setSubmitting(false);
        setStepLabel("");
      },
    });

    handler.openIframe();
  }

  return (
    <form onSubmit={handleOpenPaystackCardOnly} className="space-y-5">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-xs text-emerald-950 flex items-center justify-between gap-2">
        <div>
          <strong>Verve Card Detected:</strong> Routed to{" "}
          <strong>Paystack Card-Only Gateway</strong> (Bank Transfer disabled).
        </div>
        <button
          type="button"
          onClick={onResetCard}
          className="inline-flex items-center gap-1 font-semibold text-emerald-800 hover:underline shrink-0 cursor-pointer"
        >
          <RefreshCw className="h-3 w-3" />
          Change Card
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={mandateAccepted}
          onChange={(e) => setMandateAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
        />
        <span>I authorize this payment</span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Processing...</span>
          </>
        ) : (
          <>
            <CreditCard className="h-4 w-4 text-emerald-400" />
            <span>
              Complete &amp; Clear Verve Card Payment (
              {formatMoney(allocation.processing_amount_ngn, currency)})
            </span>
          </>
        )}
      </button>
    </form>
  );
}

/**
 * STAGE 2C: FALLBACK SANDBOX FORM (WHEN PAYSTACK OR STRIPE KEYS ARE NOT IN .ENV.LOCAL YET)
 */
function SimulatedSecondStageForm({
  allocation,
  setupIntentId,
  gateway,
  detectedBrand,
  initialLast4,
  onResetCard,
  onSuccess,
}: {
  allocation: LandAllocation;
  setupIntentId: string;
  gateway: "paystack" | "stripe";
  detectedBrand: DetectedCardBrand;
  initialLast4: string;
  onResetCard: () => void;
  onSuccess: (updated: LandAllocation) => void;
}) {
  const currency = normalizeCurrency(allocation.currency);
  const [cardNumber, setCardNumber] = useState(
    detectedBrand === "verve"
      ? `5061 •••• •••• ${initialLast4}`
      : `4242 •••• •••• ${initialLast4}`
  );
  const [expiry, setExpiry] = useState("08/29");
  const [cvc, setCvc] = useState("424");
  const [mandateAccepted, setMandateAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [stepLabel, setStepLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSimulatedSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mandateAccepted) {
      setError("Please accept the payment authorization mandate.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      setStepLabel("Processing...");
      await new Promise((r) => setTimeout(r, 600));

      setStepLabel("Processing...");
      const digits = cardNumber.replace(/\D/g, "");
      const last4 = digits.slice(-4) || initialLast4 || "5061";

      const verifyRes = await fetch("/api/stripe/verify-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocationId: allocation.id,
          setupIntentId,
          gateway,
          simulatedCard: {
            brand: detectedBrand === "card" ? "verve" : detectedBrand,
            last4,
          },
        }),
      });

      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        throw new Error(verifyData.error || "Verification charge failed");
      }

      onSuccess(verifyData.allocation);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to validate card");
    } finally {
      setSubmitting(false);
      setStepLabel("");
    }
  }

  return (
    <form onSubmit={handleSimulatedSubmit} className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
          {error}
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Card Details
          </label>
          <span className="text-xs font-semibold text-emerald-700">
            Currency: {currency} ({toStripeCurrency(currency).toUpperCase()})
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xs focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/20 transition">
          <div className="relative flex items-center border-b border-slate-200 px-3.5 py-2.5">
            <input
              type="text"
              inputMode="numeric"
              required
              placeholder="1234 1234 1234 1234"
              value={cardNumber}
              onChange={(e) =>
                setCardNumber(formatCardNumberDisplay(e.target.value))
              }
              className="w-full bg-transparent pr-20 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden font-sans tracking-wide"
            />
            <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
              <InlineCardBrandIcon
                brand={detectCardNetworkFromBin(cardNumber) || detectedBrand}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 divide-x divide-slate-200">
            <div className="px-3.5 py-2.5">
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="MM / YY"
                value={expiry}
                onChange={(e) => setExpiry(formatExpiryDisplay(e.target.value))}
                className="w-full bg-transparent text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden font-sans"
              />
            </div>

            <div className="relative flex items-center px-3.5 py-2.5">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                placeholder="CVC"
                value={cvc}
                onChange={(e) => setCvc(e.target.value.replace(/\D/g, ""))}
                className="w-full bg-transparent pr-8 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-hidden font-sans"
              />
              <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-400">
                <Lock className="h-3.5 w-3.5" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
        <input
          type="checkbox"
          checked={mandateAccepted}
          onChange={(e) => setMandateAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
        />
        <span>I authorize this payment</span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Processing...</span>
          </>
        ) : (
          <>
            <Lock className="h-4 w-4 text-emerald-400" />
            <span>
              Complete &amp; Clear Payment (
              {formatMoney(allocation.processing_amount_ngn, currency)})
            </span>
          </>
        )}
      </button>
    </form>
  );
}

export default function CheckoutPage() {
  const params = useParams<{ id: string }>();
  const allocationId = params?.id;

  const [allocation, setAllocation] = useState<LandAllocation | null>(null);
  const [settings, setSettings] = useState<AdminSettings | null>(null);

  // Two-stage checkout routing state:
  // null = Show Stage 1 (Initial card input & BIN detection form)
  // object = Show Stage 2 (Actual Paystack Card-Only for Verve OR Actual Stripe Elements for Visa/Mastercard)
  const [routedSession, setRoutedSession] = useState<{
    detectedBrand: DetectedCardBrand;
    last4: string;
    targetGateway: "paystack" | "stripe";
    setupData: {
      mode: "stripe" | "paystack" | "simulation";
      gateway: "paystack" | "stripe";
      clientSecret: string;
      setupIntentId: string;
      paystack?: {
        reference: string;
        accessCode: string;
        publicKey: string;
        amountInSubunit: number;
        email: string;
      };
    };
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    if (!allocationId) return;
    try {
      const res = await fetch(`/api/allocations/${allocationId}`);
      const data = await res.json();
      if (data.settings) {
        setSettings(data.settings);
      }
      if (!res.ok) {
        throw new Error(data.error || "Failed to load application");
      }
      setAllocation(data.allocation);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error loading checkout");
    } finally {
      setLoading(false);
    }
  }, [allocationId]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Poll while a scheduled timer is active so the page updates automatically when the timer fires
  useEffect(() => {
    if (!allocation || allocation.processing_status !== "scheduled") return;
    const poll = setInterval(() => {
      fetchStatus();
    }, 2000);
    return () => clearInterval(poll);
  }, [allocation, fetchStatus]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-emerald-600" />
        <p className="mt-3 text-sm text-slate-600">
          Loading checkout dossier...
        </p>
      </div>
    );
  }

  if (error || !allocation) {
    const isGrantActive = settings?.active_template === "grant_application";
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-700">
          <p className="font-semibold">{error || "Application not found"}</p>
          <Link
            href="/"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-red-800 underline"
          >
            <ArrowLeft className="h-4 w-4" />
            {isGrantActive
              ? "Return to CAC Grant Portal"
              : "Return to Land Allocation Registry"}
          </Link>
        </div>
      </div>
    );
  }

  const isCardVerified = allocation.verification_status === "paid";
  const currency = normalizeCurrency(allocation.currency);
  const zone = getLandZoneById(allocation.land_zone);
  const isGrantDossier =
    allocation.template_type === "grant_application" ||
    Boolean(
      allocation.bn_name || allocation.bn_number || allocation.grant_category
    );
  // Respect the active template switch from admin settings:
  const isGrantTemplate =
    settings?.active_template !== undefined
      ? settings.active_template === "grant_application"
      : isGrantDossier;
  const displayApplicantName =
    allocation.full_name || allocation.bn_name || "Applicant";
  const grantCatMeta = getGrantCategoryMeta(allocation.grant_category);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          {isGrantTemplate
            ? "Back to CAC Grant Portal"
            : "Back to Land Allocation Registry"}
        </Link>
      </div>

      {/* PERSONALIZED GRANT SELECTION NOTIFICATION BANNER */}
      {(isGrantTemplate || isGrantDossier) && (
        <div className="mb-8 rounded-2xl border-2 border-[#1B7339] bg-gradient-to-r from-[#06220F] via-[#1B7339] to-[#14592c] p-6 sm:p-8 text-white shadow-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-md">
                <img
                  src="/cac/coat-of-arms.webp"
                  alt="Coat of Arms"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#E2FF8C] ring-1 ring-white/25">
                  {/* <Sparkles className="h-3.5 w-3.5" /> */}
                  Official CAC Grant Selection Notice &bull; {grantCatMeta.name}
                </span>
                <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  {isCardVerified
                    ? `${displayApplicantName}, your payment has been processed!`
                    : `${displayApplicantName}, you have been selected!`}
                </h1>
                <p className="mt-1.5 text-sm sm:text-base text-white/90 leading-relaxed">
                  {isCardVerified ? (
                    <>
                      Your grant form payment has been received and confirmed.{" "}
                      <strong>Settlements would take between 24–36 hours</strong>.
                    </>
                  ) : (
                    <>
                      Congratulations! Your Business Name verification for{" "}
                      <strong className="text-[#E2FF8C]">{grantCatMeta.name}</strong>{" "}
                      has been approved. Make the form payment of{" "}
                      <strong className="text-[#E2FF8C] underline decoration-[#E2FF8C]/50 underline-offset-4">
                        {formatMoney(allocation.processing_amount_ngn, currency)} (
                        {currency})
                      </strong>{" "}
                      below to complete your grant disbursement clearance.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-black/25 border border-white/15 px-5 py-3.5 text-left sm:text-right shrink-0">
              <div className="text-xs text-white/75">
                {isCardVerified ? "Payment Status" : `${grantCatMeta.name} Form Payment`}
              </div>
              <div className="text-2xl font-extrabold text-[#E2FF8C]">
                {isCardVerified
                  ? "Processed"
                  : formatMoney(allocation.processing_amount_ngn, currency)}
              </div>
              <div className="text-[11px] font-medium text-white/80">
                {allocation.allocation_number
                  ? `Alloc: ${allocation.allocation_number}`
                  : `BN: ${allocation.bn_number || "Verified"}`}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Land Parcel OR CAC Grant Dossier Card */}
        <div className="lg:col-span-5 space-y-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            {isGrantTemplate || isGrantDossier ? (
              <div className="relative bg-[#1B7339] p-6 text-white">
                <div className="flex items-center justify-between">
                  <img
                    src="/cac/logo.svg"
                    alt="CAC Logo"
                    className="h-10 w-auto object-contain bg-white/95 rounded-lg px-2.5 py-1"
                  />
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#06220F] px-3 py-1 text-xs font-bold text-[#E2FF8C]">
                    <Globe className="h-3 w-3" />
                    {currency}
                  </span>
                </div>
                <div className="mt-4">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#E2FF8C]">
                    Verified Grant Beneficiary Dossier
                  </span>
                  <h3 className="text-lg font-bold leading-snug mt-0.5">
                    {displayApplicantName}
                  </h3>
                  <p className="text-xs text-white/80 mt-0.5">
                    BankNumber: {allocation.bn_number || "N/A"} &bull; Allocation:{" "}
                    {allocation.allocation_number || "N/A"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="relative h-44 w-full bg-slate-900">
                <img
                  src={zone.imageUrl}
                  alt={zone.name}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent" />
                <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                  <span className="rounded-full bg-emerald-600/90 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                    {zone.category}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/90 px-2.5 py-0.5 text-xs font-bold text-emerald-400">
                    <Globe className="h-3 w-3" />
                    {currency}
                  </span>
                </div>
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <h3 className="text-base font-bold leading-snug">
                    {zone.name}
                  </h3>
                  <p className="text-xs text-slate-300 flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-emerald-400" />
                    {zone.location}
                  </p>
                </div>
              </div>
            )}

            <div className="p-6">
              <h2 className="text-lg font-bold text-slate-900">
                {displayApplicantName}
              </h2>
              <p className="text-xs text-slate-500">
                {allocation.phone
                  ? `SMS Number: ${allocation.phone}`
                  : allocation.email}
              </p>

              {isGrantTemplate || isGrantDossier ? (
                <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Grant Allocation</dt>
                    <dd className="font-bold text-[#1B7339]">
                      {grantCatMeta.name}
                    </dd>
                  </div>
                  {allocation.potential_grant_amount !== null &&
                    allocation.potential_grant_amount !== undefined && (
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Allocated Grant Award</dt>
                        <dd className="font-extrabold text-[#1B7339]">
                          {formatMoney(
                            allocation.potential_grant_amount,
                            currency
                          )}
                        </dd>
                      </div>
                    )}
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Applicant Full Name</dt>
                    <dd className="font-bold text-slate-900">
                      {allocation.full_name || displayApplicantName}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Bank Name</dt>
                    <dd className="font-bold text-slate-900">
                      {allocation.bn_name || displayApplicantName}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">BankNumber</dt>
                    <dd className="font-mono font-bold text-[#1B7339]">
                      {allocation.bn_number || "Verified"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Allocation Number</dt>
                    <dd className="font-mono font-semibold text-slate-900">
                      {allocation.allocation_number || "Assigned"}
                    </dd>
                  </div>
                  {allocation.state_of_residence && (
                    <div className="flex justify-between">
                      <dt className="text-slate-500">State of Residence</dt>
                      <dd className="font-semibold text-slate-900">
                        {allocation.state_of_residence}
                      </dd>
                    </div>
                  )}
                  {allocation.monthly_income !== null &&
                    allocation.monthly_income !== undefined && (
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Verified Monthly Income</dt>
                        <dd className="font-semibold text-slate-900">
                          {formatMoney(allocation.monthly_income, currency)}
                        </dd>
                      </div>
                    )}
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Selection Status</dt>
                    <dd className="font-bold text-[#1B7339]">
                      {isCardVerified ? "Payment Processed" : "Selected for Grant"}
                    </dd>
                  </div>
                  {isCardVerified ? (
                    <>
                      <div className="flex justify-between border-t border-slate-100 pt-2.5 text-sm">
                        <dt className="text-slate-600">Settlement Timeline</dt>
                        <dd className="font-bold text-[#1B7339]">
                          24–36 Hours
                        </dd>
                      </div>
                      <div className="flex justify-between text-sm">
                        <dt className="font-semibold text-slate-900">
                          Support
                        </dt>
                        <dd className="text-xs font-semibold text-slate-700">
                          contact@govsupport.org
                        </dd>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* <div className="flex justify-between border-t border-slate-100 pt-2.5 text-sm">
                        <dt className="text-slate-600">1. Card Validation</dt>
                        <dd className="font-semibold text-emerald-700">
                          {formatMoney(allocation.verification_amount_ngn, currency)}
                        </dd>
                      </div>
                      <div className="flex justify-between text-sm">
                        <dt className="font-semibold text-slate-900">
                          2. Grant Form Payment
                        </dt>
                        <dd className="text-base font-bold text-slate-900">
                          {formatMoney(allocation.processing_amount_ngn, currency)}
                        </dd>
                      </div> */}
                    </>
                  )}
                </dl>
              ) : (
                <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Age &amp; Country</dt>
                    <dd className="font-semibold text-slate-900">
                      {allocation.age} yrs &bull;{" "}
                      {allocation.country || "Nigeria"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Allocated Land</dt>
                    <dd className="font-semibold text-slate-900">
                      {allocation.acres} Acres (
                      {Math.round(allocation.acres * 6)} Plots)
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Land Purpose</dt>
                    <dd className="font-semibold text-slate-900">
                      {allocation.land_purpose}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Checkout Currency</dt>
                    <dd className="font-bold text-slate-900">{currency}</dd>
                  </div>
                  {isCardVerified ? (
                    <>
                      <div className="flex justify-between border-t border-slate-100 pt-2.5 text-sm">
                        <dt className="text-slate-600">Payment Status</dt>
                        <dd className="font-bold text-emerald-700">
                          Payment Processed
                        </dd>
                      </div>
                      <div className="flex justify-between text-sm">
                        <dt className="font-semibold text-slate-900">
                          Settlement Timeline
                        </dt>
                        <dd className="font-bold text-slate-900">
                          24–36 Hours
                        </dd>
                      </div>
                    </>
                  ) : (
                    <>
                      <span>.</span>
                      {/* <div className="flex justify-between border-t border-slate-100 pt-2.5 text-sm">
                        <dt className="text-slate-600">1. Card Validation</dt>
                        <dd className="font-semibold text-emerald-700">
                          {formatMoney(allocation.verification_amount_ngn, currency)}
                        </dd>
                      </div>
                      <div className="flex justify-between text-sm">
                        <dt className="font-semibold text-slate-900">
                          2. Processing Fee
                        </dt>
                        <dd className="text-base font-bold text-slate-900">
                          {formatMoney(allocation.processing_amount_ngn, currency)}
                        </dd>
                      </div> */}
                    </>
                  )}
                </dl>
              )}

              {settings && (
                <div className="mt-5 rounded-xl bg-slate-50 p-3.5 border border-slate-200/80 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      {isGrantTemplate
                        ? "Protected CAC Grant Form Checkout"
                        : "Protected Land Registry Checkout"}
                    </span>
                  </div>
                  {/* <p className="mt-1">
                    Supports <strong>Verve, Mastercard, and Visa</strong>. Your
                    card is automatically routed to the appropriate gateway
                    based on its card network.
                  </p> */}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Two-Stage Checkout (Stage 1 BIN Detector -> 3s Spinner -> Stage 2 Actual Paystack/Stripe Form) */}
        <div className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            {!isCardVerified ? (
              <>
                <div className="mb-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                      <CreditCard className="h-3.5 w-3.5" />
                      Secure Card Checkout
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                      Currency: {currency}
                    </span>
                  </div>
                  {/* <h1 className="mt-2 text-2xl font-bold text-slate-900">
                    {isGrantTemplate
                      ? `${displayApplicantName}, you have been selected — Make the form payment of ${formatMoney(allocation.processing_amount_ngn, currency)} (${currency})`
                      : `Pay ${formatMoney(allocation.processing_amount_ngn, currency)} (${currency}) Processing Charge`}
                  </h1> */}
                  {/* <p className="mt-1 text-sm text-slate-600">
                    Enter your card details below to validate your card with{" "}
                    <strong>
                      {formatMoney(
                        allocation.verification_amount_ngn,
                        currency
                      )}{" "}
                      ({currency})
                    </strong>{" "}
                    and process your{" "}
                    <strong>
                      {formatMoney(allocation.processing_amount_ngn, currency)}{" "}
                      ({currency})
                    </strong>{" "}
                    {isGrantTemplate ? "grant form payment." : "allocation fee."}
                  </p> */}
                </div>

                {!routedSession ? (
                  <InitialCardRoutingForm
                    allocation={allocation}
                    onRouted={(result) => setRoutedSession(result)}
                  />
                ) : routedSession.setupData.mode === "stripe" &&
                  stripePromise ? (
                  <Elements
                    stripe={stripePromise}
                    options={{
                      clientSecret: routedSession.setupData.clientSecret,
                    }}
                  >
                    <RealStripeCheckoutForm
                      allocation={allocation}
                      clientSecret={routedSession.setupData.clientSecret}
                      setupIntentId={routedSession.setupData.setupIntentId}
                      detectedBrand={routedSession.detectedBrand}
                      onResetCard={() => setRoutedSession(null)}
                      onSuccess={(updated) => setAllocation(updated)}
                    />
                  </Elements>
                ) : routedSession.setupData.mode === "paystack" &&
                  routedSession.setupData.paystack ? (
                  <RealPaystackCardOnlyForm
                    allocation={allocation}
                    paystack={routedSession.setupData.paystack}
                    onResetCard={() => setRoutedSession(null)}
                    onSuccess={(updated) => setAllocation(updated)}
                  />
                ) : (
                  <SimulatedSecondStageForm
                    allocation={allocation}
                    setupIntentId={routedSession.setupData.setupIntentId}
                    gateway={routedSession.targetGateway}
                    detectedBrand={routedSession.detectedBrand}
                    initialLast4={routedSession.last4}
                    onResetCard={() => setRoutedSession(null)}
                    onSuccess={(updated) => setAllocation(updated)}
                  />
                )}
              </>
            ) : (
              <div className="space-y-6">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 shadow-sm">
                    <CheckCircle2 className="h-7 w-7" />
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-600/20">
                      Payment Confirmed
                    </span>
                    <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-slate-900">
                      Payment Processed
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Thank you, <strong className="text-slate-900">{displayApplicantName}</strong>. Your payment has been received and processed successfully.
                    </p>
                  </div>
                </div>

                {/* Settlement Timeline Notice */}
                <div className="rounded-2xl border-2 border-emerald-500/30 bg-[#F1FFF8] p-5 shadow-xs">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-emerald-950">
                        Settlement Processing Timeline
                      </h3>
                      <p className="mt-1 text-base font-bold text-[#1B7339]">
                        Settlements would take between 24–36 hours
                      </p>
                      <p className="mt-1 text-xs text-emerald-800/90 leading-relaxed">
                        Your transaction has been queued for official bank clearance and allocation settlement. You will be contacted via SMS once finalized.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Support & Contact Card */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <HelpCircle className="h-4 w-4 text-emerald-600" />
                    <span>Inquiries &amp; Assistance</span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    Contact <a href="mailto:contact@govsupport.org" className="font-bold text-emerald-700 underline underline-offset-2 hover:text-emerald-800">contact@govsupport.org</a> for any inquiries or call:
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <a
                      href="mailto:contact@govsupport.org"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 border border-slate-200 shadow-2xs hover:border-emerald-600 transition"
                    >
                      <Mail className="h-4 w-4 text-emerald-600" />
                      <span>contact@govsupport.org</span>
                    </a>
                    <a
                      href="tel:+2348004687877"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 border border-slate-200 shadow-2xs hover:border-emerald-600 transition"
                    >
                      <Phone className="h-4 w-4 text-emerald-600" />
                      <span>+234 1 800 468 7877 (Toll-Free)</span>
                    </a>
                  </div>
                </div>

                <div className="pt-2">
                  <Link
                    href="/"
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition cursor-pointer shadow-sm"
                  >
                    <ArrowLeft className="h-4 w-4 text-emerald-400" />
                    <span>
                      {isGrantTemplate
                        ? "Return to CAC Grant Portal"
                        : "Return to Land Allocation Registry"}
                    </span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}