import { NextRequest, NextResponse } from "next/server";
import { normalizeCurrency } from "@/lib/currency";
import { executeProcessingFeeCharge } from "@/lib/stripe";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      allocationId,
      triggerSource = "admin_manual",
      amountNgn,
      currency,
    } = body;

    if (!allocationId) {
      return NextResponse.json(
        { error: "allocationId is required" },
        { status: 400 }
      );
    }

    const parsedAmount =
      amountNgn !== undefined ? Number(amountNgn) : undefined;
    const parsedCurrency =
      currency !== undefined ? normalizeCurrency(currency) : undefined;

    const result = await executeProcessingFeeCharge(
      allocationId,
      triggerSource,
      parsedAmount,
      parsedCurrency
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Charge failed", allocation: result.allocation },
        { status: 400 }
      );
    }

    return NextResponse.json({
      allocation: result.allocation,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to charge allocation processing fee";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
