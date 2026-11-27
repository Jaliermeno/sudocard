import { NextRequest, NextResponse } from "next/server";
import { getAllocationById } from "@/lib/db";
import { createSetupIntentForAllocation } from "@/lib/stripe";

export async function POST(req: NextRequest) {
  try {
    const { allocationId, forceGateway } = await req.json();
    if (!allocationId) {
      return NextResponse.json(
        { error: "allocationId is required" },
        { status: 400 }
      );
    }

    const allocation = await getAllocationById(allocationId);
    if (!allocation) {
      return NextResponse.json(
        { error: "Land allocation application not found" },
        { status: 404 }
      );
    }

    const validForceGateway =
      forceGateway === "paystack" || forceGateway === "stripe"
        ? forceGateway
        : undefined;

    const setupData = await createSetupIntentForAllocation(
      allocation,
      validForceGateway
    );
    return NextResponse.json(setupData);
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to create SetupIntent";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
