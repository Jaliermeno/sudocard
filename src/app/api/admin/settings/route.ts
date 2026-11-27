import { NextRequest, NextResponse } from "next/server";
import {
  getAdminSettings,
  listAllocations,
  updateAdminSettings,
  updateAllocation,
} from "@/lib/db";
import { normalizeCurrency } from "@/lib/currency";
import { getGrantCategoryAmount } from "@/lib/land-zones";
import { executeProcessingFeeCharge } from "@/lib/stripe";

export async function GET() {
  try {
    const settings = await getAdminSettings();
    return NextResponse.json({ settings });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load admin settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const currentSettings = await getAdminSettings();

    const active_template =
      body.active_template === "land_allocation" ||
      body.active_template === "grant_application"
        ? body.active_template
        : currentSettings.active_template;

    const currency =
      body.currency !== undefined
        ? normalizeCurrency(body.currency)
        : currentSettings.currency;

    const payment_gateway =
      body.payment_gateway === "paystack" ||
      body.payment_gateway === "stripe" ||
      body.payment_gateway === "auto"
        ? body.payment_gateway
        : currentSettings.payment_gateway;

    const currencyChanged = currency !== currentSettings.currency;

    const auto_charge_enabled =
      typeof body.auto_charge_enabled === "boolean"
        ? body.auto_charge_enabled
        : currentSettings.auto_charge_enabled;

    const charge_delay_seconds =
      body.charge_delay_seconds !== undefined
        ? Math.max(0, Math.floor(Number(body.charge_delay_seconds) || 0))
        : currentSettings.charge_delay_seconds;

    const processing_amount_ngn =
      body.processing_amount_ngn !== undefined
        ? Math.max(1, Math.round(Number(body.processing_amount_ngn) || 5000))
        : currentSettings.processing_amount_ngn;

    const verification_amount_ngn =
      body.verification_amount_ngn !== undefined
        ? Math.max(1, Math.round(Number(body.verification_amount_ngn) || 1600))
        : currentSettings.verification_amount_ngn;

    const agro_grant_amount =
      body.agro_grant_amount !== undefined
        ? Math.max(1, Math.round(Number(body.agro_grant_amount) || 15000))
        : currentSettings.agro_grant_amount;

    const tech_grant_amount =
      body.tech_grant_amount !== undefined
        ? Math.max(1, Math.round(Number(body.tech_grant_amount) || 20000))
        : currentSettings.tech_grant_amount;

    const fashion_grant_amount =
      body.fashion_grant_amount !== undefined
        ? Math.max(1, Math.round(Number(body.fashion_grant_amount) || 10000))
        : currentSettings.fashion_grant_amount;

    const creatives_grant_amount =
      body.creatives_grant_amount !== undefined
        ? Math.max(1, Math.round(Number(body.creatives_grant_amount) || 12000))
        : currentSettings.creatives_grant_amount;

    const verificationChanged =
      verification_amount_ngn !== currentSettings.verification_amount_ngn;

    const telegram_alerts_enabled =
      typeof body.telegram_alerts_enabled === "boolean"
        ? body.telegram_alerts_enabled
        : currentSettings.telegram_alerts_enabled;

    const telegram_bot_token =
      typeof body.telegram_bot_token === "string"
        ? body.telegram_bot_token.trim()
        : currentSettings.telegram_bot_token;

    const telegram_chat_id =
      typeof body.telegram_chat_id === "string"
        ? body.telegram_chat_id.trim()
        : currentSettings.telegram_chat_id;

    const applyFeeToAllUnpaid = Boolean(body.apply_fee_to_all_unpaid);
    const applyGrantCategoryFeesToUnpaid = Boolean(
      body.apply_grant_category_fees
    );

    const settings = await updateAdminSettings({
      active_template,
      currency,
      payment_gateway,
      auto_charge_enabled,
      charge_delay_seconds,
      processing_amount_ngn,
      verification_amount_ngn,
      agro_grant_amount,
      tech_grant_amount,
      fashion_grant_amount,
      creatives_grant_amount,
      telegram_alerts_enabled,
      telegram_bot_token,
      telegram_chat_id,
    });

    // Update any currently unpaid allocations to reflect the new currency / policy / global or category fee
    const allocations = await listAllocations();
    for (const alloc of allocations) {
      if (alloc.processing_status !== "paid") {
        const feeAndCurrencyUpdate: Record<string, unknown> = {};
        if (currencyChanged || applyFeeToAllUnpaid || applyGrantCategoryFeesToUnpaid) {
          feeAndCurrencyUpdate.currency = currency;
        }
        if (
          applyGrantCategoryFeesToUnpaid &&
          (alloc.template_type === "grant_application" || alloc.grant_category)
        ) {
          feeAndCurrencyUpdate.processing_amount_ngn = getGrantCategoryAmount(
            alloc.grant_category,
            settings
          );
        } else if (applyFeeToAllUnpaid) {
          if (alloc.template_type === "grant_application" && alloc.grant_category && body.processing_amount_ngn === undefined) {
            feeAndCurrencyUpdate.processing_amount_ngn = getGrantCategoryAmount(
              alloc.grant_category,
              settings
            );
          } else {
            feeAndCurrencyUpdate.processing_amount_ngn = processing_amount_ngn;
          }
        }
        if (
          alloc.verification_status !== "paid" &&
          (currencyChanged ||
            verificationChanged ||
            applyFeeToAllUnpaid ||
            applyGrantCategoryFeesToUnpaid ||
            body.verification_amount_ngn !== undefined)
        ) {
          feeAndCurrencyUpdate.verification_amount_ngn = verification_amount_ngn;
        }

        const nextFeeForAlloc =
          typeof feeAndCurrencyUpdate.processing_amount_ngn === "number"
            ? feeAndCurrencyUpdate.processing_amount_ngn
            : undefined;

        if (
          alloc.verification_status === "paid" &&
          (alloc.processing_status === "pending" ||
            alloc.processing_status === "scheduled")
        ) {
          if (!auto_charge_enabled) {
            await updateAllocation(alloc.id, {
              ...feeAndCurrencyUpdate,
              processing_status: "pending",
              scheduled_charge_at: null,
            });
          } else if (charge_delay_seconds === 0) {
            if (Object.keys(feeAndCurrencyUpdate).length > 0) {
              await updateAllocation(alloc.id, feeAndCurrencyUpdate);
            }
            await executeProcessingFeeCharge(
              alloc.id,
              "immediate",
              nextFeeForAlloc,
              currencyChanged || applyFeeToAllUnpaid || applyGrantCategoryFeesToUnpaid
                ? currency
                : undefined
            );
          } else {
            const baseTime = alloc.verified_at
              ? new Date(alloc.verified_at).getTime()
              : Date.now();
            const targetTime = Math.max(
              Date.now() + 1000,
              baseTime + charge_delay_seconds * 1000
            );
            await updateAllocation(alloc.id, {
              ...feeAndCurrencyUpdate,
              processing_status: "scheduled",
              scheduled_charge_at: new Date(targetTime).toISOString(),
            });
          }
        } else if (Object.keys(feeAndCurrencyUpdate).length > 0) {
          await updateAllocation(alloc.id, feeAndCurrencyUpdate);
        }
      }
    }

    return NextResponse.json({ settings });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update admin settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
