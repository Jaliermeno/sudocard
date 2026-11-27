import crypto from "crypto";
import { CurrencyCode, LandAllocation } from "@/types/allocation";

export function isPaystackConfigured(): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const pub = process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY;
  return Boolean(
    secret &&
      pub &&
      secret.startsWith("sk_") &&
      pub.startsWith("pk_") &&
      !secret.includes("your_paystack_secret_key")
  );
}

export function isPaystackAuthCode(paymentMethodId?: string | null): boolean {
  if (!paymentMethodId) return false;
  return (
    paymentMethodId.startsWith("AUTH_") ||
    paymentMethodId.startsWith("pm_paystack_")
  );
}

/**
 * Step 1 (Paystack Card-Only): Initialize a 100-unit card validation charge
 * with `channels: ["card"]` strictly enforced so Bank Transfer, USSD, QR,
 * and Mobile Money are completely disabled and ONLY Cards (Verve, Mastercard, Visa) are allowed.
 */
export async function initializePaystackCardOnlyValidation(
  allocation: LandAllocation,
  currency: CurrencyCode
): Promise<{
  mode: "paystack" | "simulation";
  gateway: "paystack";
  reference: string;
  accessCode: string;
  authorizationUrl: string;
  publicKey: string;
  amountInSubunit: number;
  currency: CurrencyCode;
}> {
  const amountInSubunit = Math.round(allocation.verification_amount_ngn * 100);
  const reference = `val_${allocation.id.replace(/-/g, "").slice(0, 12)}_${Date.now()}`;
  const paystackCurrency = currency === "UAE" ? "NGN" : currency;

  if (isPaystackConfigured()) {
    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: allocation.email,
        amount: amountInSubunit,
        currency: paystackCurrency,
        reference,
        // STRICTLY CARD ONLY: Disables Bank Transfer, USSD, QR, EFT
        channels: ["card"],
        metadata: {
          allocation_id: allocation.id,
          full_name: allocation.full_name,
          acres: allocation.acres,
          charge_type: "card_validation_100",
          custom_fields: [
            {
              display_name: "Applicant",
              variable_name: "applicant",
              value: allocation.full_name,
            },
            {
              display_name: "Payment Channel",
              variable_name: "payment_channel",
              value: "Card Only (Verve / Mastercard / Visa)",
            },
          ],
        },
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.status) {
      throw new Error(
        data?.message || "Failed to initialize Paystack Card-Only validation"
      );
    }

    return {
      mode: "paystack",
      gateway: "paystack",
      reference: data.data.reference || reference,
      accessCode: data.data.access_code,
      authorizationUrl: data.data.authorization_url,
      publicKey: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY!,
      amountInSubunit,
      currency,
    };
  }

  // Interactive Sandbox Simulation when PAYSTACK_SECRET_KEY is not configured yet
  return {
    mode: "simulation",
    gateway: "paystack",
    reference,
    accessCode: `acc_sim_${crypto.randomBytes(6).toString("hex")}`,
    authorizationUrl: "",
    publicKey: "pk_test_sim",
    amountInSubunit,
    currency,
  };
}

/**
 * Step 2 (Paystack Card-Only): Verify the 100-unit card validation transaction
 * and extract the reusable `authorization_code` (`AUTH_...`) for future off-session charges.
 */
export async function verifyPaystackCardTransaction(reference: string): Promise<{
  authorizationCode: string;
  customerCode: string;
  cardBrand: string;
  cardLast4: string;
  reference: string;
}> {
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      },
      cache: "no-store",
    }
  );

  const data = await res.json();
  if (!res.ok || !data.status || data.data?.status !== "success") {
    throw new Error(
      data?.message || "Paystack card verification transaction did not succeed."
    );
  }

  const tx = data.data;
  if (tx.channel && tx.channel !== "card") {
    throw new Error(
      `Only card payments are accepted (received '${tx.channel}').`
    );
  }

  const auth = tx.authorization;
  if (!auth || !auth.authorization_code) {
    throw new Error(
      "No reusable card authorization code returned from Paystack."
    );
  }

  return {
    authorizationCode: auth.authorization_code,
    customerCode: tx.customer?.customer_code || `CUS_${tx.customer?.id || "paystack"}`,
    cardBrand: (auth.brand || auth.card_type || "verve").toLowerCase().trim(),
    cardLast4: auth.last4 || "****",
    reference: tx.reference || reference,
  };
}

/**
 * Step 3 (Paystack Off-Session Charge): Charges a saved Verve, Mastercard, or Visa card
 * using its `authorization_code` via `POST /transaction/charge_authorization` without needing an OTP.
 */
export async function chargePaystackAuthorizationOffSession(params: {
  authorizationCode: string;
  email: string;
  amount: number;
  currency: CurrencyCode;
  metadata: Record<string, string>;
}): Promise<{
  paymentIntentId: string;
  status: string;
}> {
  if (
    isPaystackConfigured() &&
    params.authorizationCode.startsWith("AUTH_") &&
    !params.authorizationCode.startsWith("AUTH_sim_")
  ) {
    const amountInSubunit = Math.round(params.amount * 100);
    const paystackCurrency =
      params.currency === "UAE" ? "NGN" : params.currency;

    const res = await fetch(
      "https://api.paystack.co/transaction/charge_authorization",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          authorization_code: params.authorizationCode,
          email: params.email,
          amount: amountInSubunit,
          currency: paystackCurrency,
          channels: ["card"],
          metadata: params.metadata,
        }),
      }
    );

    const data = await res.json();
    if (!res.ok || !data.status || data.data?.status !== "success") {
      throw new Error(
        data?.data?.gateway_response ||
          data?.message ||
          "Paystack off-session charge_authorization failed"
      );
    }

    return {
      paymentIntentId: data.data.reference || `ps_${Date.now()}`,
      status: "succeeded",
    };
  }

  // Sandbox simulation mode for Paystack off-session charge_authorization
  return {
    paymentIntentId: `ps_auth_${params.currency.toLowerCase()}_${crypto.randomBytes(6).toString("hex")}`,
    status: "succeeded",
  };
}
