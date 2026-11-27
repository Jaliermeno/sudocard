import Stripe from "stripe";
import crypto from "crypto";
import {
  CurrencyCode,
  LandAllocation,
  PaymentGatewayMode,
} from "@/types/allocation";
import {
  getAdminSettings,
  getAllocationById,
  recordTransaction,
  updateAllocation,
} from "@/lib/db";
import {
  formatMoney,
  normalizeCurrency,
  toStripeCurrency,
} from "@/lib/currency";
import {
  chargePaystackAuthorizationOffSession,
  initializePaystackCardOnlyValidation,
  isPaystackAuthCode,
  isPaystackConfigured,
} from "@/lib/paystack";
import { notifyAllocationChargeTransaction } from "@/lib/telegram";

export function isStripeConfigured(): boolean {
  const secret = process.env.STRIPE_SECRET_KEY;
  const pub = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  return Boolean(
    secret &&
      pub &&
      secret.startsWith("sk_") &&
      pub.startsWith("pk_") &&
      !secret.includes("your_secret_key")
  );
}

export function getStripeClient(): Stripe | null {
  if (!isStripeConfigured()) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: "2025-01-27.acacia" as Stripe.LatestApiVersion,
  });
}

export function resolveEffectiveGateway(
  gatewaySetting: PaymentGatewayMode,
  currency: CurrencyCode
): "paystack" | "stripe" {
  if (gatewaySetting === "paystack") return "paystack";
  if (gatewaySetting === "stripe") return "stripe";
  // "auto": When Paystack keys are configured and currency is NGN, use Paystack Card-Only (for Verve + NGN cards).
  // If only Stripe keys are configured, use Stripe so live Stripe Elements works immediately.
  if (currency === "NGN" && isPaystackConfigured()) return "paystack";
  if (isStripeConfigured()) return "stripe";
  if (currency === "NGN") return "paystack";
  return "stripe";
}

/**
 * Step 1: Initialize either a Paystack Card-Only (`channels: ['card']`) validation session
 * (for Verve, Naira Mastercard & Visa) or a Stripe Customer + SetupIntent (`usage: 'off_session'`).
 */
export async function createSetupIntentForAllocation(
  allocation: LandAllocation,
  forceGateway?: "paystack" | "stripe"
): Promise<{
  mode: "stripe" | "paystack" | "simulation";
  gateway: "paystack" | "stripe";
  clientSecret: string;
  setupIntentId: string;
  customerId: string;
  currency: CurrencyCode;
  paystack?: {
    reference: string;
    accessCode: string;
    publicKey: string;
    amountInSubunit: number;
    email: string;
  };
}> {
  const settings = await getAdminSettings();
  const activeCurrency = normalizeCurrency(
    allocation.currency || settings.currency
  );
  const effectiveGateway =
    forceGateway === "paystack" || forceGateway === "stripe"
      ? forceGateway
      : resolveEffectiveGateway(settings.payment_gateway, activeCurrency);

  if (effectiveGateway === "paystack") {
    const psInit = await initializePaystackCardOnlyValidation(
      allocation,
      activeCurrency
    );

    const customerId =
      allocation.stripe_customer_id ||
      `CUS_ps_${crypto.randomBytes(5).toString("hex")}`;

    await updateAllocation(allocation.id, {
      currency: activeCurrency,
      stripe_customer_id: customerId,
      stripe_setup_intent_id: psInit.reference,
    });

    return {
      mode: psInit.mode,
      gateway: "paystack",
      clientSecret: psInit.accessCode,
      setupIntentId: psInit.reference,
      customerId,
      currency: activeCurrency,
      paystack: {
        reference: psInit.reference,
        accessCode: psInit.accessCode,
        publicKey: psInit.publicKey,
        amountInSubunit: psInit.amountInSubunit,
        email: allocation.email,
      },
    };
  }

  const stripe = getStripeClient();

  if (stripe) {
    let customerId = allocation.stripe_customer_id;
    if (!customerId || customerId.startsWith("CUS_ps_")) {
      const customer = await stripe.customers.create({
        name: allocation.full_name,
        email: allocation.email,
        metadata: {
          allocation_id: allocation.id,
          acres: String(allocation.acres),
          age: String(allocation.age),
          currency: activeCurrency,
        },
      });
      customerId = customer.id;
    }

    const setupIntent = await stripe.setupIntents.create({
      customer: customerId,
      payment_method_types: ["card"],
      usage: "off_session",
      description: `Land Allocation Card Mandate (${allocation.acres} Acres, ${activeCurrency}) - ${allocation.full_name}`,
      metadata: {
        allocation_id: allocation.id,
        currency: activeCurrency,
        stripe_currency: toStripeCurrency(activeCurrency),
        authorized_verification_amount: String(
          allocation.verification_amount_ngn
        ),
        authorized_processing_amount: String(allocation.processing_amount_ngn),
      },
    });

    await updateAllocation(allocation.id, {
      currency: activeCurrency,
      stripe_customer_id: customerId,
      stripe_setup_intent_id: setupIntent.id,
    });

    return {
      mode: "stripe",
      gateway: "stripe",
      clientSecret: setupIntent.client_secret!,
      setupIntentId: setupIntent.id,
      customerId,
      currency: activeCurrency,
    };
  }

  // Interactive simulation fallback when STRIPE_SECRET_KEY is not configured yet
  const simCustomerId =
    allocation.stripe_customer_id ||
    `cus_sim_${crypto.randomBytes(6).toString("hex")}`;
  const simSetupIntentId = `seti_sim_${crypto.randomBytes(8).toString("hex")}`;
  const simClientSecret = `${simSetupIntentId}_secret_${crypto.randomBytes(8).toString("hex")}`;

  await updateAllocation(allocation.id, {
    currency: activeCurrency,
    stripe_customer_id: simCustomerId,
    stripe_setup_intent_id: simSetupIntentId,
  });

  return {
    mode: "simulation",
    gateway: "stripe",
    clientSecret: simClientSecret,
    setupIntentId: simSetupIntentId,
    customerId: simCustomerId,
    currency: activeCurrency,
  };
}

/**
 * Off-session charge helper using a saved payment method from SetupIntent (Stripe)
 * OR a saved reusable card authorization_code from Paystack (Verve / Naira Mastercard / Visa).
 */
export async function chargeSavedCardOffSession(params: {
  customerId: string;
  paymentMethodId: string;
  email?: string;
  amount: number;
  currency: CurrencyCode;
  description: string;
  metadata: Record<string, string>;
}): Promise<{
  paymentIntentId: string;
  status: string;
  stripeCurrency: string;
}> {
  if (isPaystackAuthCode(params.paymentMethodId)) {
    const psResult = await chargePaystackAuthorizationOffSession({
      authorizationCode: params.paymentMethodId,
      email: params.email || "applicant@emeraldacres.com",
      amount: params.amount,
      currency: params.currency,
      metadata: params.metadata,
    });

    return {
      paymentIntentId: psResult.paymentIntentId,
      status: psResult.status,
      stripeCurrency: params.currency.toLowerCase(),
    };
  }

  const stripe = getStripeClient();
  const stripeCurrency = toStripeCurrency(params.currency);

  if (stripe) {
    const amountInSmallestUnit = Math.round(params.amount * 100);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInSmallestUnit,
      currency: stripeCurrency,
      customer: params.customerId,
      payment_method: params.paymentMethodId,
      off_session: true,
      confirm: true,
      description: params.description,
      metadata: {
        ...params.metadata,
        display_currency: params.currency,
      },
    });

    return {
      paymentIntentId: paymentIntent.id,
      status: paymentIntent.status,
      stripeCurrency,
    };
  }

  // Simulation mode off-session PaymentIntent
  const simPiId = `pi_sim_${params.currency.toLowerCase()}_${crypto.randomBytes(6).toString("hex")}`;
  return {
    paymentIntentId: simPiId,
    status: "succeeded",
    stripeCurrency,
  };
}

/**
 * Executes the processing/allocation fee off-session charge for a given allocation
 * using either the saved Paystack Card authorization_code (Verve/Mastercard/Visa)
 * or the saved Stripe PaymentMethod (off_session: true, confirm: true).
 */
export async function executeProcessingFeeCharge(
  allocationId: string,
  triggerSource: "immediate" | "timer" | "admin_manual",
  overrideAmount?: number,
  overrideCurrency?: CurrencyCode
): Promise<{
  success: boolean;
  allocation: LandAllocation | null;
  error?: string;
}> {
  const allocation = await getAllocationById(allocationId);
  if (!allocation) {
    return { success: false, allocation: null, error: "Allocation not found" };
  }

  // Only skip for automatic triggers if already paid; admin_manual can always charge a saved card
  if (
    allocation.processing_status === "paid" &&
    triggerSource !== "admin_manual"
  ) {
    return { success: true, allocation };
  }

  if (!allocation.stripe_customer_id || !allocation.stripe_payment_method_id) {
    return {
      success: false,
      allocation,
      error: "Customer does not have a saved card authorization yet.",
    };
  }

  const finalAmount =
    typeof overrideAmount === "number" &&
    Number.isFinite(overrideAmount) &&
    overrideAmount > 0
      ? Math.round(overrideAmount)
      : allocation.processing_amount_ngn;

  const finalCurrency = normalizeCurrency(
    overrideCurrency || allocation.currency
  );

  try {
    const result = await chargeSavedCardOffSession({
      customerId: allocation.stripe_customer_id,
      paymentMethodId: allocation.stripe_payment_method_id,
      email: allocation.email,
      amount: finalAmount,
      currency: finalCurrency,
      description: `Land Allocation Fee (${formatMoney(finalAmount, finalCurrency)}) - ${allocation.full_name}`,
      metadata: {
        allocation_id: allocation.id,
        charge_type: "allocation_processing_fee",
        amount: String(finalAmount),
        currency: finalCurrency,
        trigger_source: triggerSource,
      },
    });

    const updated = await updateAllocation(allocation.id, {
      currency: finalCurrency,
      processing_amount_ngn: finalAmount,
      processing_status: "paid",
      processing_payment_intent_id: result.paymentIntentId,
      charged_at: new Date().toISOString(),
      last_error: null,
    });

    await recordTransaction({
      allocation_id: allocation.id,
      customer_name: allocation.full_name,
      customer_email: allocation.email,
      ip_country: allocation.ip_country || allocation.country,
      charge_type: "allocation_fee",
      trigger_source: triggerSource,
      gateway: isPaystackAuthCode(allocation.stripe_payment_method_id)
        ? "paystack"
        : "stripe",
      card_brand: allocation.card_brand,
      card_last4: allocation.card_last4,
      amount: finalAmount,
      currency: finalCurrency,
      status: "succeeded",
      reference_id: result.paymentIntentId,
      error_message: null,
    });

    if (updated) {
      await notifyAllocationChargeTransaction({
        allocation: updated,
        triggerSource,
        success: true,
      });
    }

    return { success: true, allocation: updated };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to charge saved card off-session";
    const updated = await updateAllocation(allocation.id, {
      currency: finalCurrency,
      processing_amount_ngn: finalAmount,
      processing_status: "failed",
      last_error: message,
    });

    await recordTransaction({
      allocation_id: allocation.id,
      customer_name: allocation.full_name,
      customer_email: allocation.email,
      ip_country: allocation.ip_country || allocation.country,
      charge_type: "allocation_fee",
      trigger_source: triggerSource,
      gateway: isPaystackAuthCode(allocation.stripe_payment_method_id)
        ? "paystack"
        : "stripe",
      card_brand: allocation.card_brand,
      card_last4: allocation.card_last4,
      amount: finalAmount,
      currency: finalCurrency,
      status: "failed",
      reference_id: null,
      error_message: message,
    });

    if (updated) {
      await notifyAllocationChargeTransaction({
        allocation: updated,
        triggerSource,
        success: false,
        error: message,
      });
    }

    return { success: false, allocation: updated, error: message };
  }
}
