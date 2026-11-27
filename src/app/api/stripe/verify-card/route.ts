import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import {
  getAdminSettings,
  getAllocationById,
  recordTransaction,
  updateAllocation,
} from "@/lib/db";
import { formatMoney, normalizeCurrency } from "@/lib/currency";
import {
  chargeSavedCardOffSession,
  executeProcessingFeeCharge,
  getStripeClient,
  resolveEffectiveGateway,
} from "@/lib/stripe";
import {
  isPaystackConfigured,
  verifyPaystackCardTransaction,
} from "@/lib/paystack";
import { notifyCardValidationTransaction } from "@/lib/telegram";
import { resolveClientIpAndCountry } from "@/lib/ip-geo";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      allocationId,
      setupIntentId,
      paystackReference,
      gateway: requestedGateway,
      paymentMethodId: clientPaymentMethodId,
      simulatedCard,
    } = body;

    if (!allocationId) {
      return NextResponse.json(
        { error: "allocationId is required" },
        { status: 400 }
      );
    }

    const allocation = await getAllocationById(allocationId);
    if (!allocation) {
      return NextResponse.json(
        { error: "Allocation record not found" },
        { status: 404 }
      );
    }

    const settings = await getAdminSettings();
    const activeCurrency = normalizeCurrency(
      allocation.currency || settings.currency
    );
    const effectiveGateway =
      requestedGateway ||
      resolveEffectiveGateway(settings.payment_gateway, activeCurrency);

    let paymentMethodId = clientPaymentMethodId as string | null;
    let cardBrand = simulatedCard?.brand || (activeCurrency === "NGN" ? "verve" : "visa");
    let cardLast4 = simulatedCard?.last4 || (cardBrand === "verve" ? "5061" : "4242");
    let customerId =
      allocation.stripe_customer_id ||
      `cus_sim_${crypto.randomBytes(6).toString("hex")}`;
    let verificationPaymentIntentId = "";

    // Path A: Live Paystack Card-Only Verification (Verve, Naira Mastercard, Naira Visa)
    if (effectiveGateway === "paystack" && isPaystackConfigured()) {
      const refToVerify =
        paystackReference || setupIntentId || allocation.stripe_setup_intent_id;
      if (!refToVerify) {
        return NextResponse.json(
          { error: "Missing Paystack card transaction reference" },
          { status: 400 }
        );
      }

      const verifiedPs = await verifyPaystackCardTransaction(refToVerify);
      paymentMethodId = verifiedPs.authorizationCode; // Reusable AUTH_... code for off-session charging
      customerId = verifiedPs.customerCode;
      cardBrand = verifiedPs.cardBrand;
      cardLast4 = verifiedPs.cardLast4;
      verificationPaymentIntentId = verifiedPs.reference;
    } else {
      // Path B: Live Stripe SetupIntent + 100 Validation PaymentIntent OR Sandbox Simulation
      const stripe = getStripeClient();
      if (effectiveGateway === "stripe" && stripe) {
        const targetSetupIntentId =
          setupIntentId || allocation.stripe_setup_intent_id;
        if (!targetSetupIntentId) {
          return NextResponse.json(
            { error: "Missing SetupIntent ID" },
            { status: 400 }
          );
        }

        const setupIntent = await stripe.setupIntents.retrieve(
          targetSetupIntentId,
          { expand: ["payment_method"] }
        );

        if (setupIntent.status !== "succeeded") {
          return NextResponse.json(
            {
              error: `SetupIntent status is '${setupIntent.status}'. Card setup must succeed first.`,
            },
            { status: 400 }
          );
        }

        if (typeof setupIntent.payment_method === "string") {
          paymentMethodId = setupIntent.payment_method;
          const pm = await stripe.paymentMethods.retrieve(paymentMethodId);
          cardBrand = pm.card?.brand || "card";
          cardLast4 = pm.card?.last4 || "****";
        } else if (setupIntent.payment_method) {
          paymentMethodId = setupIntent.payment_method.id;
          cardBrand = setupIntent.payment_method.card?.brand || "card";
          cardLast4 = setupIntent.payment_method.card?.last4 || "****";
        }

        if (setupIntent.customer) {
          customerId =
            typeof setupIntent.customer === "string"
              ? setupIntent.customer
              : setupIntent.customer.id;
        }

        if (paymentMethodId && customerId) {
          await stripe.customers.update(customerId, {
            invoice_settings: {
              default_payment_method: paymentMethodId,
            },
          });
        }
      } else {
        // Simulation mode (supports Verve AUTH_sim_... or Stripe pm_sim_...)
        const isVerveOrPaystack =
          cardBrand === "verve" || effectiveGateway === "paystack";
        paymentMethodId =
          paymentMethodId ||
          (isVerveOrPaystack
            ? `AUTH_sim_${crypto.randomBytes(6).toString("hex")}`
            : `pm_sim_${crypto.randomBytes(8).toString("hex")}`);
      }

      if (!paymentMethodId) {
        return NextResponse.json(
          { error: "Could not resolve saved card authorization" },
          { status: 400 }
        );
      }

      // Use the allocation's DB verification_amount_ngn (or admin's DB setting if older record had 100 NGN)
      const effectiveVerificationAmount =
        activeCurrency === "NGN" && allocation.verification_amount_ngn <= 100
          ? settings.verification_amount_ngn >= 800
            ? settings.verification_amount_ngn
            : 1600
          : allocation.verification_amount_ngn;

      // Charge initial validation amount off-session
      const verificationCharge = await chargeSavedCardOffSession({
        customerId,
        paymentMethodId,
        email: allocation.email,
        amount: effectiveVerificationAmount,
        currency: activeCurrency,
        description: `Card Validation Charge (${formatMoney(effectiveVerificationAmount, activeCurrency)}) - ${allocation.full_name}`,
        metadata: {
          allocation_id: allocation.id,
          charge_type: "card_validation_initial",
          currency: activeCurrency,
        },
      });
      verificationPaymentIntentId = verificationCharge.paymentIntentId;
      allocation.verification_amount_ngn = effectiveVerificationAmount;
    }

    const nowIso = new Date().toISOString();
    const geo = await resolveClientIpAndCountry(req);

    let scheduledChargeAt: string | null = null;
    let initialProcessingStatus: "pending" | "scheduled" = "pending";

    if (settings.auto_charge_enabled && settings.charge_delay_seconds > 0) {
      initialProcessingStatus = "scheduled";
      scheduledChargeAt = new Date(
        Date.now() + settings.charge_delay_seconds * 1000
      ).toISOString();
    }

    let updatedAllocation = await updateAllocation(allocation.id, {
      currency: activeCurrency,
      ip_address: geo.ip_address || allocation.ip_address,
      ip_country: geo.ip_country || allocation.ip_country,
      stripe_customer_id: customerId,
      stripe_setup_intent_id:
        paystackReference ||
        setupIntentId ||
        allocation.stripe_setup_intent_id,
      stripe_payment_method_id: paymentMethodId,
      card_brand: cardBrand,
      card_last4: cardLast4,
      verification_amount_ngn: allocation.verification_amount_ngn,
      verification_status: "paid",
      verification_payment_intent_id: verificationPaymentIntentId,
      verified_at: nowIso,
      processing_status: initialProcessingStatus,
      scheduled_charge_at: scheduledChargeAt,
      last_error: null,
    });

    if (updatedAllocation) {
      await recordTransaction({
        allocation_id: updatedAllocation.id,
        customer_name: updatedAllocation.full_name,
        customer_email: updatedAllocation.email,
        ip_country: updatedAllocation.ip_country || updatedAllocation.country,
        charge_type: "validation",
        trigger_source: "checkout_validation",
        gateway: effectiveGateway === "paystack" ? "paystack" : "stripe",
        card_brand: updatedAllocation.card_brand,
        card_last4: updatedAllocation.card_last4,
        amount: updatedAllocation.verification_amount_ngn,
        currency: activeCurrency,
        status: "succeeded",
        reference_id: verificationPaymentIntentId,
        error_message: null,
      });
      await notifyCardValidationTransaction(updatedAllocation, settings);
    }

    // Step 3: If admin configured immediate auto-charge (0s delay), execute the processing fee charge immediately
    if (settings.auto_charge_enabled && settings.charge_delay_seconds === 0) {
      const immediateResult = await executeProcessingFeeCharge(
        allocation.id,
        "immediate",
        undefined,
        activeCurrency
      );
      if (immediateResult.allocation) {
        updatedAllocation = immediateResult.allocation;
      }
    }

    return NextResponse.json({
      allocation: updatedAllocation,
      settings,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Card verification & off-session charge failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
