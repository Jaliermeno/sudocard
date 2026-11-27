import { NextRequest, NextResponse } from "next/server";
import {
  getAdminSettings,
  getAllocationById,
  isSupabaseConfigured,
  updateAllocation,
} from "@/lib/db";
import { normalizeCurrency } from "@/lib/currency";
import {
  getGrantCategoryAmount,
  getGrantCategoryMeta,
  normalizeGrantCategory,
} from "@/lib/land-zones";
import { executeProcessingFeeCharge, isStripeConfigured } from "@/lib/stripe";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    let allocation = await getAllocationById(id);
    const settings = await getAdminSettings();

    if (!allocation) {
      return NextResponse.json(
        { error: "Application not found", settings },
        { status: 404 }
      );
    }

    if (
      allocation.verification_status === "paid" &&
      allocation.processing_status === "scheduled" &&
      allocation.scheduled_charge_at &&
      new Date(allocation.scheduled_charge_at).getTime() <= Date.now()
    ) {
      const res = await executeProcessingFeeCharge(allocation.id, "timer");
      if (res.allocation) {
        allocation = res.allocation;
      }
    }

    return NextResponse.json({
      allocation,
      settings,
      env: {
        supabaseConfigured: isSupabaseConfigured(),
        stripeConfigured: isStripeConfigured(),
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load application";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const allocation = await getAllocationById(id);
    if (!allocation) {
      return NextResponse.json(
        { error: "Application not found" },
        { status: 404 }
      );
    }

    const body = await req.json();
    const updates: Record<string, unknown> = {};

    if (body.grant_category !== undefined) {
      const catId = normalizeGrantCategory(body.grant_category);
      const catMeta = getGrantCategoryMeta(catId);
      updates.grant_category = catId;
      updates.occupation = catMeta.name;
      if (body.processing_amount_ngn === undefined && body.sync_category_fee) {
        const settings = await getAdminSettings();
        updates.processing_amount_ngn = getGrantCategoryAmount(catId, settings);
      }
    }

    if (body.processing_amount_ngn !== undefined) {
      const parsedAmount = Math.round(Number(body.processing_amount_ngn));
      if (!Number.isFinite(parsedAmount) || parsedAmount < 1) {
        return NextResponse.json(
          { error: "Allocation charge must be at least 1." },
          { status: 400 }
        );
      }
      updates.processing_amount_ngn = parsedAmount;
    }

    if (body.currency !== undefined) {
      updates.currency = normalizeCurrency(body.currency);
    }

    if (typeof body.grant_selected === "boolean") {
      updates.grant_selected = body.grant_selected;
    }

    if (typeof body.full_name === "string" && body.full_name.trim()) {
      updates.full_name = body.full_name.trim();
    }

    if (typeof body.bn_name === "string" && body.bn_name.trim()) {
      updates.bn_name = body.bn_name.trim();
      if (!body.full_name) {
        updates.full_name = body.bn_name.trim();
      }
    }

    if (typeof body.bn_number === "string") {
      updates.bn_number = body.bn_number.trim();
    }

    if (typeof body.allocation_number === "string") {
      updates.allocation_number = body.allocation_number.trim();
    }

    if (typeof body.phone === "string") {
      updates.phone = body.phone.trim();
    }

    const updated = await updateAllocation(id, updates);

    return NextResponse.json({ allocation: updated });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update customer fee";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
