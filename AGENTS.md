# AGENTS.md — Architecture, Conventions & Zero-Redundancy Guide

This document defines the canonical architecture, domain rules, and coding standards for the **Emerald Acres Land Allocation & Multi-Currency Stripe Off-Session Checkout** codebase. All human developers and AI agents working in this repository must follow these principles to keep the codebase modular, DRY (Don't Repeat Yourself), and production-ready.

---

## 1. Core Domain Workflow

The platform implements a two-phase **Land Allocation Registration & Off-Session Card Billing** pipeline:

1. **Multi-Stage Land Allocation Wizard (`/`)**
   - **Stage 1 (Applicant Profile):** Collects `full_name`, `email`, `phone`, `age` ($\ge 18$), `country`, and `occupation`.
   - **Stage 2 (Land Parcel & Zone Selection):** Displays visual land zone cards with photography, infrastructure badges, `land_zone`, `land_purpose`, and `acres` requested ($1\text{ Acre} \approx 6\text{ standard plots} \approx 4,046.86\text{ m}^2$).
   - **Stage 3 (Review & Fee Summary):** Displays the complete application dossier and active currency breakdown before creating the record via `POST /api/allocations`.

2. **Stripe `SetupIntent` + Off-Session Validation Checkout (`/checkout/[id]`)**
   - **Card Mandate Setup:** Calls `POST /api/stripe/setup-intent` to create a Stripe Customer and `SetupIntent` with `usage: "off_session"`. Any 3DS challenge is completed once during card setup.
   - **Immediate Validation Charge (`100` / `$1` equivalent units):** Once the `SetupIntent` succeeds, `POST /api/stripe/verify-card` attaches the saved `payment_method` and immediately executes an off-session `PaymentIntent` (`off_session: true, confirm: true`) in the active currency (`NGN`, `USD`, `GBP`, `EUR`, or `UAE`) to prove the card can make payment.
   - **Automated Timer or Manual Allocation Charge:**
     - If `auto_charge_enabled === true` and `charge_delay_seconds === 0`, the allocation processing fee is charged immediately off-session.
     - If `auto_charge_enabled === true` and `charge_delay_seconds > 0` (e.g., `5s`, `5m`, `20m`), `scheduled_charge_at` is set and the off-session charge runs automatically when the countdown expires.
     - If `auto_charge_enabled === false`, the card remains in `Ready` state until an administrator triggers `POST /api/stripe/charge-processing`.

3. **Restricted Admin Multi-Currency, Fee & Timer Control (`/destroyer`)**
   - **Hidden Route & `.env` Credentials:** The admin panel is never linked in the public UI and is exclusively accessible at `/destroyer`, protected by `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env.local` via `src/lib/admin-auth.ts`.
   - **Global Controls:** Switch active currency (`NGN`, `USD`, `GBP`, `EUR`, `UAE`), set a single allocation charge for everyone (or new applicants only), and configure the off-session timer (`0s`, `5s`, `5m`, `20m`, or custom seconds).
   - **Per-Customer Overrides:** Edit an individual customer's currency or fee inline (`PATCH /api/allocations/[id]`) or charge their saved card immediately (`POST /api/stripe/charge-processing`).

---

## 2. Directory Structure & Single-Responsibility Boundaries

```text
src/
├── types/
│   └── allocation.ts          # Single source of truth for TypeScript interfaces & unions
├── lib/
│   ├── admin-auth.ts          # Hardcoded .env ADMIN_EMAIL & ADMIN_PASSWORD session validator
│   ├── currency.ts            # Currency metadata, symbol formatting, and Stripe ISO mapping
│   ├── ip-geo.ts              # Client IP & country geolocation resolver on form/checkout submit
│   ├── land-zones.ts          # Curated land zones, imagery URLs, purposes, and country list
│   ├── db.ts                  # Unified Supabase + local JSON (.data/store.json) persistence
│   ├── paystack.ts            # Paystack Card-Only (channels: ['card']) Verve/NGN off-session charger
│   ├── stripe.ts              # Unified Stripe SetupIntent + Paystack Card-Only off-session router
│   └── telegram.ts            # Centralized Telegram Bot HTML transaction alert dispatcher
└── app/
    ├── globals.css            # Tailwind CSS v4 imports and root theme tokens
    ├── layout.tsx             # Global header navigation and footer shell (no admin links)
    ├── page.tsx               # 3-Stage Land Allocation Wizard with land imagery
    ├── checkout/[id]/page.tsx # Stripe Elements / Sandbox SetupIntent & live timer checkout
    ├── destroyer/page.tsx     # Restricted Admin dashboard gated by .env email/password
    └── api/
        ├── allocations/
        │   ├── route.ts       # GET (list + run due timers) & POST (create allocation)
        │   └── [id]/route.ts  # GET (single allocation + due timer check) & PATCH (custom fee/currency)
        ├── admin/
        │   ├── auth/route.ts     # GET, POST & DELETE admin session authentication
        │   └── settings/route.ts # GET & PUT global currency, fee, auto-charge mode, timer & Telegram config
        ├── telegram/
        │   └── test/route.ts  # POST verify & send a live test alert to Telegram
        └── stripe/
            ├── setup-intent/route.ts      # POST create Stripe Customer + off_session SetupIntent
            ├── verify-card/route.ts       # POST verify SetupIntent + charge 100 validation + Telegram alert
            └── charge-processing/route.ts # POST execute off-session allocation fee PaymentIntent
```

---

## 3. Zero-Redundancy Rules (Strict DRY Policy)

1. **No Hardcoded Currency Symbols or ISO Mappings in Components/Routes**
   - Always import `formatMoney`, `normalizeCurrency`, `toStripeCurrency`, and `SUPPORTED_CURRENCIES` from `@/lib/currency`.
   - Never duplicate currency switch statements or hardcode `₦` / `$` in UI templates when rendering dynamic fee amounts.

2. **No Duplicate Land Zone or Country Definitions**
   - All land zone cards, images, plot ratios, and supported countries live exclusively in `@/lib/land-zones`.
   - Both the multi-stage allocation wizard (`/`) and the checkout/admin views must reference `@/lib/land-zones` helpers to resolve zone imagery and metadata.

3. **No Direct Database or File I/O Outside `src/lib/db.ts`**
   - Route handlers must never instantiate `@supabase/supabase-js` or read `.data/store.json` directly.
   - All persistence goes through `getAdminSettings`, `updateAdminSettings`, `createAllocation`, `getAllocationById`, `listAllocations`, and `updateAllocation` in `@/lib/db`.

4. **No Duplicate Stripe Off-Session Charge Logic**
   - Both immediate charges, timed auto-charges, and manual admin charges must call `executeProcessingFeeCharge` in `@/lib/stripe`.
   - Never create raw `stripe.paymentIntents.create` calls inside Next.js API route handlers.

5. **Next.js App Router Route Handler Exports**
   - Files named `route.ts` under `src/app/api/**` must **only** export valid HTTP method handlers (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`). Internal helper functions in `route.ts` must remain non-exported so Next.js static type generation succeeds.

---

## 4. Environment & Dual-Mode Resilience

- **Supabase:** Uses `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or `NEXT_PUBLIC_SUPABASE_ANON_KEY`). When unconfigured in local development, `src/lib/db.ts` automatically falls back to `.data/store.json`.
- **Stripe:** Uses `STRIPE_SECRET_KEY` and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`. When unconfigured in local development, `src/lib/stripe.ts` and `/checkout/[id]` automatically run in interactive sandbox simulation mode so the entire `SetupIntent` -> `100` validation -> timed/manual off-session charge pipeline can be tested end-to-end without external credentials.
