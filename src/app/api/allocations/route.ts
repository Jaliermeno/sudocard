import { NextRequest, NextResponse } from "next/server";
import {
  createAllocation,
  getAdminSettings,
  isSupabaseConfigured,
  listAllocations,
  listTransactions,
} from "@/lib/db";
import {
  executeProcessingFeeCharge,
  isStripeConfigured,
} from "@/lib/stripe";
import { resolveClientIpAndCountry } from "@/lib/ip-geo";
import { normalizeCurrency } from "@/lib/currency";
import {
  calculateGrantAward,
  generateAutoAllocationNumber,
  getGrantCategoryAmount,
  getGrantCategoryMeta,
  normalizeGrantCategory,
} from "@/lib/land-zones";
import { notifyNewFormSubmission } from "@/lib/telegram";

async function processDueScheduledCharges() {
  const allocations = await listAllocations();
  const now = Date.now();

  for (const alloc of allocations) {
    if (
      alloc.verification_status === "paid" &&
      alloc.processing_status === "scheduled" &&
      alloc.scheduled_charge_at &&
      new Date(alloc.scheduled_charge_at).getTime() <= now
    ) {
      await executeProcessingFeeCharge(alloc.id, "timer");
    }
  }
}

export async function GET() {
  try {
    await processDueScheduledCharges();
    const [allocations, settings, transactions] = await Promise.all([
      listAllocations(),
      getAdminSettings(),
      listTransactions(),
    ]);

    return NextResponse.json({
      allocations,
      settings,
      transactions,
      env: {
        supabaseConfigured: isSupabaseConfigured(),
        stripeConfigured: isStripeConfigured(),
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      template_type,
      full_name,
      email,
      phone,
      age,
      country,
      occupation,
      acres,
      land_zone,
      land_purpose,
      currency,
      processing_amount_ngn,
      // Grant application fields
      grant_category,
      bn_name,
      bn_number,
      allocation_number,
      potential_grant_amount,
      state_of_residence,
      monthly_income,
      grant_selected,
    } = body;

    const isGrant =
      template_type === "grant_application" ||
      Boolean(bn_name && typeof bn_name === "string" && bn_name.trim());

    const geo = await resolveClientIpAndCountry(req);

    if (isGrant) {
      const resolvedBnName =
        (typeof bn_name === "string" && bn_name.trim()) ||
        (typeof full_name === "string" && full_name.trim()) ||
        "";

      const resolvedFullName =
        (typeof full_name === "string" && full_name.trim()) ||
        resolvedBnName;

      if (!resolvedFullName) {
        return NextResponse.json(
          { error: "Applicant full name is required." },
          { status: 400 }
        );
      }

      if (!resolvedBnName) {
        return NextResponse.json(
          { error: "Bank Name is required." },
          { status: 400 }
        );
      }

      if (!bn_number || typeof bn_number !== "string" || !bn_number.trim()) {
        return NextResponse.json(
          { error: "BankNumber is required." },
          { status: 400 }
        );
      }

      // Automatically assign allocation number if not provided
      const resolvedAllocationNumber =
        typeof allocation_number === "string" && allocation_number.trim()
          ? allocation_number.trim()
          : generateAutoAllocationNumber();

      if (!phone || typeof phone !== "string" || !phone.trim()) {
        return NextResponse.json(
          { error: "Phone number for SMS notification is required." },
          { status: 400 }
        );
      }

      if (
        !state_of_residence ||
        typeof state_of_residence !== "string" ||
        !state_of_residence.trim()
      ) {
        return NextResponse.json(
          { error: "State of residence is required." },
          { status: 400 }
        );
      }

      const parsedIncome = Number(monthly_income);
      if (!Number.isFinite(parsedIncome) || parsedIncome < 0) {
        return NextResponse.json(
          { error: "Please enter a valid monthly income." },
          { status: 400 }
        );
      }

      const resolvedCategory = normalizeGrantCategory(grant_category);
      const catMeta = getGrantCategoryMeta(resolvedCategory);

      const cleanBnSlug = bn_number
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const resolvedEmail =
        typeof email === "string" && email.includes("@")
          ? email.trim()
          : `${cleanBnSlug || "grant"}@cac-grant.gov.ng`;

      let resolvedPotentialGrant: number | null = null;
      if (
        potential_grant_amount !== undefined &&
        potential_grant_amount !== null &&
        Number(potential_grant_amount) > 0
      ) {
        resolvedPotentialGrant = Math.round(Number(potential_grant_amount));
      } else {
        const settings = await getAdminSettings();
        const baseAmount = getGrantCategoryAmount(resolvedCategory, settings);
        const awardCalc = calculateGrantAward(
          baseAmount,
          currency ? normalizeCurrency(currency) : settings.currency
        );
        resolvedPotentialGrant = awardCalc.randomAward;
      }

      const allocation = await createAllocation({
        template_type: "grant_application",
        grant_category: resolvedCategory,
        full_name: resolvedFullName,
        email: resolvedEmail,
        phone: phone.trim(),
        age: Number(age) >= 18 ? Number(age) : 30,
        country:
          typeof country === "string" && country.trim() ? country : "Nigeria",
        ip_address: geo.ip_address,
        ip_country: geo.ip_country,
        occupation: catMeta.name,
        acres: 1,
        land_zone: "emerald-agro-valley",
        land_purpose: `${catMeta.name} • ${bn_number.trim()} (${resolvedAllocationNumber})`,
        currency: currency ? normalizeCurrency(currency) : undefined,
        processing_amount_ngn:
          processing_amount_ngn !== undefined
            ? Number(processing_amount_ngn)
            : undefined,
        bn_name: resolvedBnName,
        bn_number: bn_number.trim(),
        allocation_number: resolvedAllocationNumber,
        potential_grant_amount: resolvedPotentialGrant,
        state_of_residence: state_of_residence.trim(),
        monthly_income: parsedIncome,
        grant_selected: Boolean(grant_selected),
      });

      // Dispatch Telegram alert for new Grant form submission (non-blocking)
      notifyNewFormSubmission(allocation).catch((err) => {
        console.error("Telegram grant form submission alert failed:", err);
      });

      return NextResponse.json({ allocation }, { status: 201 });
    }

    // Land Allocation validation
    if (!full_name || typeof full_name !== "string" || !full_name.trim()) {
      return NextResponse.json(
        { error: "Applicant full name is required." },
        { status: 400 }
      );
    }

    const resolvedLandEmail =
      typeof email === "string" && email.includes("@")
        ? email.trim()
        : `${full_name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "")
          .slice(0, 20)}@emeraldacres.com`;

    const parsedAge = Number(age) || 30;
    if (!Number.isFinite(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      return NextResponse.json(
        { error: "Applicant must be at least 18 years old." },
        { status: 400 }
      );
    }

    const parsedAcres = Number(acres) || 1;
    if (
      !Number.isFinite(parsedAcres) ||
      parsedAcres <= 0 ||
      parsedAcres > 10000
    ) {
      return NextResponse.json(
        { error: "Please enter a valid number of acres greater than 0." },
        { status: 400 }
      );
    }

    const allocation = await createAllocation({
      template_type: "land_allocation",
      full_name,
      email: resolvedLandEmail,
      phone: typeof phone === "string" ? phone : "",
      age: parsedAge,
      country:
        typeof country === "string" && country.trim() ? country : "Nigeria",
      ip_address: geo.ip_address,
      ip_country: geo.ip_country,
      occupation:
        typeof occupation === "string" && occupation.trim()
          ? occupation
          : "Individual Applicant",
      acres: parsedAcres,
      land_zone:
        typeof land_zone === "string" && land_zone.trim()
          ? land_zone
          : "emerald-agro-valley",
      land_purpose:
        typeof land_purpose === "string" && land_purpose.trim()
          ? land_purpose
          : "Residential Estate Development",
      currency: currency ? normalizeCurrency(currency) : undefined,
      processing_amount_ngn:
        processing_amount_ngn !== undefined
          ? Number(processing_amount_ngn)
          : undefined,
      grant_selected: true,
    });

    // Dispatch Telegram alert for new Land allocation form submission (non-blocking)
    notifyNewFormSubmission(allocation).catch((err) => {
      console.error("Telegram land form submission alert failed:", err);
    });

    return NextResponse.json({ allocation }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to create application";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
