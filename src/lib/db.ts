import { createClient, SupabaseClient } from "@supabase/supabase-js";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import {
  ActiveTemplateMode,
  AdminSettings,
  CurrencyCode,
  GrantCategoryId,
  LandAllocation,
  TransactionLog,
} from "@/types/allocation";
import { normalizeCurrency } from "@/lib/currency";
import {
  getGrantCategoryAmount,
  getGrantCategoryMeta,
  normalizeGrantCategory,
} from "@/lib/land-zones";

const IS_SERVERLESS =
  Boolean(
    process.env.NETLIFY ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.VERCEL
  ) || process.cwd().startsWith("/var/task");

const PRIMARY_DATA_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), "emerald-acres-data")
  : path.join(process.cwd(), ".data");
const FALLBACK_TMP_DIR = path.join(os.tmpdir(), "emerald-acres-data");

interface LocalStore {
  admin_settings: AdminSettings;
  land_allocations: LandAllocation[];
  transaction_logs?: TransactionLog[];
}

const globalForStore = globalThis as unknown as {
  __inMemoryLocalStore?: LocalStore;
};

const DEFAULT_SETTINGS: AdminSettings = {
  id: 1,
  active_template: "grant_application",
  currency: "NGN",
  payment_gateway: "auto",
  auto_charge_enabled: true,
  charge_delay_seconds: 300, // Default 5 minutes
  verification_amount_ngn: 1600, // ~$1.00 USD equivalent in NGN
  processing_amount_ngn: 5000,
  agro_grant_amount: 15000,
  tech_grant_amount: 20000,
  fashion_grant_amount: 10000,
  creatives_grant_amount: 12000,
  telegram_alerts_enabled: true,
  telegram_bot_token: process.env.TELEGRAM_BOT_TOKEN || "",
  telegram_chat_id: process.env.TELEGRAM_CHAT_ID || "",
  updated_at: new Date().toISOString(),
};

function hydrateSettings(raw?: Partial<AdminSettings> | null): AdminSettings {
  const gw = raw?.payment_gateway;
  const payment_gateway =
    gw === "paystack" || gw === "stripe" || gw === "auto" ? gw : "auto";
  const tpl = raw?.active_template;
  const active_template: ActiveTemplateMode =
    tpl === "land_allocation" || tpl === "grant_application"
      ? tpl
      : DEFAULT_SETTINGS.active_template;

  return {
    ...DEFAULT_SETTINGS,
    ...(raw || {}),
    active_template,
    currency: normalizeCurrency(raw?.currency || DEFAULT_SETTINGS.currency),
    payment_gateway,
    agro_grant_amount:
      Number(raw?.agro_grant_amount) >= 1
        ? Math.round(Number(raw?.agro_grant_amount))
        : DEFAULT_SETTINGS.agro_grant_amount,
    tech_grant_amount:
      Number(raw?.tech_grant_amount) >= 1
        ? Math.round(Number(raw?.tech_grant_amount))
        : DEFAULT_SETTINGS.tech_grant_amount,
    fashion_grant_amount:
      Number(raw?.fashion_grant_amount) >= 1
        ? Math.round(Number(raw?.fashion_grant_amount))
        : DEFAULT_SETTINGS.fashion_grant_amount,
    creatives_grant_amount:
      Number(raw?.creatives_grant_amount) >= 1
        ? Math.round(Number(raw?.creatives_grant_amount))
        : DEFAULT_SETTINGS.creatives_grant_amount,
    telegram_alerts_enabled:
      typeof raw?.telegram_alerts_enabled === "boolean"
        ? raw.telegram_alerts_enabled
        : true,
    telegram_bot_token:
      raw?.telegram_bot_token || process.env.TELEGRAM_BOT_TOKEN || "",
    telegram_chat_id:
      raw?.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || "",
  };
}

function hydrateAllocation(
  item: Partial<LandAllocation>,
  fallbackCurrency: CurrencyCode = "NGN"
): LandAllocation {
  const inferredTemplate: ActiveTemplateMode =
    item.template_type === "grant_application" ||
    item.template_type === "land_allocation"
      ? item.template_type
      : item.bn_name || item.bn_number || item.grant_category
        ? "grant_application"
        : "land_allocation";

  const bnName = item.bn_name ?? null;
  const fullName = item.full_name?.trim() || bnName?.trim() || "Applicant";
  const grantCat: GrantCategoryId | null =
    inferredTemplate === "grant_application"
      ? normalizeGrantCategory(item.grant_category)
      : item.grant_category
        ? normalizeGrantCategory(item.grant_category)
        : null;

  return {
    id: item.id || crypto.randomUUID(),
    template_type: inferredTemplate,
    full_name: fullName,
    email:
      item.email?.trim() ||
      `${(item.bn_number || "applicant").toLowerCase().replace(/[^a-z0-9]/g, "")}@cac-grant.gov.ng`,
    phone: item.phone || "",
    age: Number(item.age) || 18,
    country: item.country || "Nigeria",
    ip_address: item.ip_address || null,
    ip_country: item.ip_country || null,
    occupation:
      item.occupation ||
      (inferredTemplate === "grant_application"
        ? getGrantCategoryMeta(grantCat).name
        : "Individual Applicant"),
    acres: Number(item.acres) || 1,
    land_zone: item.land_zone || "emerald-agro-valley",
    land_purpose:
      item.land_purpose ||
      (inferredTemplate === "grant_application"
        ? `${getGrantCategoryMeta(grantCat).name} Disbursement`
        : "Residential Estate Development"),
    currency: normalizeCurrency(item.currency || fallbackCurrency),

    grant_category: grantCat,
    bn_name: bnName,
    bn_number: item.bn_number ?? null,
    allocation_number: item.allocation_number ?? null,
    potential_grant_amount:
      item.potential_grant_amount !== undefined &&
      item.potential_grant_amount !== null
        ? Number(item.potential_grant_amount)
        : null,
    state_of_residence: item.state_of_residence ?? null,
    monthly_income:
      item.monthly_income !== undefined && item.monthly_income !== null
        ? Number(item.monthly_income)
        : null,
    grant_selected:
      typeof item.grant_selected === "boolean"
        ? item.grant_selected
        : inferredTemplate === "land_allocation",

    stripe_customer_id: item.stripe_customer_id || null,
    stripe_setup_intent_id: item.stripe_setup_intent_id || null,
    stripe_payment_method_id: item.stripe_payment_method_id || null,
    card_brand: item.card_brand || null,
    card_last4: item.card_last4 || null,
    verification_amount_ngn: Number(item.verification_amount_ngn) || 1600,
    verification_status: item.verification_status || "pending",
    verification_payment_intent_id: item.verification_payment_intent_id || null,
    verified_at: item.verified_at || null,
    processing_amount_ngn: Number(item.processing_amount_ngn) || 5000,
    processing_status: item.processing_status || "pending",
    processing_payment_intent_id: item.processing_payment_intent_id || null,
    scheduled_charge_at: item.scheduled_charge_at || null,
    charged_at: item.charged_at || null,
    last_error: item.last_error || null,
    created_at: item.created_at || new Date().toISOString(),
  };
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      url.startsWith("http") &&
      !url.includes("your-project-id.supabase.co")
  );
}

function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

function resolveWritableStoreFile(): string | null {
  for (const dir of [PRIMARY_DATA_DIR, FALLBACK_TMP_DIR]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      return path.join(dir, "store.json");
    } catch {
      // Try next writable directory
    }
  }
  return null;
}

function getDefaultStore(): LocalStore {
  if (!globalForStore.__inMemoryLocalStore) {
    globalForStore.__inMemoryLocalStore = {
      admin_settings: hydrateSettings(DEFAULT_SETTINGS),
      land_allocations: [],
      transaction_logs: [],
    };
  }
  return globalForStore.__inMemoryLocalStore;
}

function readLocalStore(): LocalStore {
  try {
    const filePath = resolveWritableStoreFile();
    if (!filePath) {
      return getDefaultStore();
    }
    if (!fs.existsSync(filePath)) {
      const initial = getDefaultStore();
      try {
        fs.writeFileSync(filePath, JSON.stringify(initial, null, 2), "utf-8");
      } catch {
        // Ignore write error on read-only FS
      }
      return initial;
    }
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw) as LocalStore;
    parsed.admin_settings = hydrateSettings(parsed.admin_settings);
    parsed.land_allocations = (parsed.land_allocations || []).map((item) =>
      hydrateAllocation(item, parsed.admin_settings.currency)
    );
    globalForStore.__inMemoryLocalStore = parsed;
    return parsed;
  } catch {
    return getDefaultStore();
  }
}

function writeLocalStore(store: LocalStore): void {
  globalForStore.__inMemoryLocalStore = store;
  try {
    const filePath = resolveWritableStoreFile();
    if (filePath) {
      fs.writeFileSync(filePath, JSON.stringify(store, null, 2), "utf-8");
    }
  } catch {
    // Serverless read-only filesystem fallback — kept in memory while Supabase handles persistence
  }
}

export async function getAdminSettings(): Promise<AdminSettings> {
  const store = readLocalStore();
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("admin_settings")
      .select("*")
      .eq("id", 1)
      .single();
    if (!error && data) {
      const sbSettings = data as Partial<AdminSettings>;
      return hydrateSettings({
        ...store.admin_settings,
        ...sbSettings,
        active_template:
          sbSettings.active_template || store.admin_settings.active_template,
      });
    }
  }
  return store.admin_settings;
}

export async function updateAdminSettings(
  updates: Partial<
    Pick<
      AdminSettings,
      | "active_template"
      | "currency"
      | "payment_gateway"
      | "auto_charge_enabled"
      | "charge_delay_seconds"
      | "processing_amount_ngn"
      | "verification_amount_ngn"
      | "agro_grant_amount"
      | "tech_grant_amount"
      | "fashion_grant_amount"
      | "creatives_grant_amount"
      | "telegram_alerts_enabled"
      | "telegram_bot_token"
      | "telegram_chat_id"
    >
  >
): Promise<AdminSettings> {
  const updated_at = new Date().toISOString();
  const normalizedUpdates = {
    ...updates,
    ...(updates.currency ? { currency: normalizeCurrency(updates.currency) } : {}),
  };

  const store = readLocalStore();
  store.admin_settings = hydrateSettings({
    ...store.admin_settings,
    ...normalizedUpdates,
    updated_at,
  });
  writeLocalStore(store);

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("admin_settings")
      .upsert({ id: 1, ...normalizedUpdates, updated_at })
      .eq("id", 1)
      .select("*")
      .single();
    if (!error && data) {
      return hydrateSettings({
        ...store.admin_settings,
        ...(data as Partial<AdminSettings>),
      });
    }
  }

  return store.admin_settings;
}

export async function createAllocation(input: {
  template_type?: ActiveTemplateMode;
  full_name: string;
  email?: string;
  phone?: string;
  age?: number;
  country?: string;
  ip_address?: string | null;
  ip_country?: string | null;
  occupation?: string;
  acres?: number;
  land_zone?: string;
  land_purpose?: string;
  currency?: CurrencyCode;
  processing_amount_ngn?: number;
  grant_category?: GrantCategoryId | null;
  bn_name?: string | null;
  bn_number?: string | null;
  allocation_number?: string | null;
  potential_grant_amount?: number | null;
  state_of_residence?: string | null;
  monthly_income?: number | null;
  grant_selected?: boolean;
}): Promise<LandAllocation> {
  const settings = await getAdminSettings();
  const activeCurrency = normalizeCurrency(input.currency || settings.currency);
  const templateType: ActiveTemplateMode =
    input.template_type ||
    (input.bn_name || input.bn_number || input.grant_category
      ? "grant_application"
      : "land_allocation");

  const grantCategory: GrantCategoryId | null =
    templateType === "grant_application"
      ? normalizeGrantCategory(input.grant_category)
      : input.grant_category
        ? normalizeGrantCategory(input.grant_category)
        : null;

  const categoryDefaultFee =
    templateType === "grant_application"
      ? getGrantCategoryAmount(grantCategory, settings)
      : settings.processing_amount_ngn;

  const cleanName = (input.full_name || input.bn_name || "Applicant").trim();
  const fallbackEmail = `${(input.bn_number || cleanName || "applicant")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 24)}@cac-grant.gov.ng`;

  const newRecord: LandAllocation = hydrateAllocation(
    {
      id: crypto.randomUUID(),
      template_type: templateType,
      full_name: cleanName,
      email: (input.email || fallbackEmail).trim(),
      phone: (input.phone || "").trim(),
      age: Number(input.age) || 25,
      country: (input.country || "Nigeria").trim(),
      ip_address: input.ip_address || null,
      ip_country: input.ip_country || null,
      occupation: (
        input.occupation ||
        (templateType === "grant_application"
          ? getGrantCategoryMeta(grantCategory).name
          : "Individual Applicant")
      ).trim(),
      acres: Number(input.acres) || 1,
      land_zone: input.land_zone || "emerald-agro-valley",
      land_purpose:
        input.land_purpose ||
        (templateType === "grant_application"
          ? `${getGrantCategoryMeta(grantCategory).name} • ${input.bn_number || "BN"}`
          : "Residential Estate Development"),
      currency: activeCurrency,
      grant_category: grantCategory,
      bn_name: input.bn_name ? input.bn_name.trim() : null,
      bn_number: input.bn_number ? input.bn_number.trim() : null,
      allocation_number: input.allocation_number
        ? input.allocation_number.trim()
        : null,
      potential_grant_amount:
        input.potential_grant_amount !== undefined &&
        input.potential_grant_amount !== null
          ? Number(input.potential_grant_amount)
          : null,
      state_of_residence: input.state_of_residence
        ? input.state_of_residence.trim()
        : null,
      monthly_income:
        input.monthly_income !== undefined && input.monthly_income !== null
          ? Number(input.monthly_income)
          : null,
      grant_selected:
        typeof input.grant_selected === "boolean"
          ? input.grant_selected
          : templateType === "land_allocation",
      verification_amount_ngn: settings.verification_amount_ngn,
      processing_amount_ngn:
        input.processing_amount_ngn !== undefined &&
        Number(input.processing_amount_ngn) >= 1
          ? Math.round(Number(input.processing_amount_ngn))
          : categoryDefaultFee,
      created_at: new Date().toISOString(),
    },
    activeCurrency
  );

  const store = readLocalStore();
  store.land_allocations.unshift(newRecord);
  writeLocalStore(store);

  const supabase = getSupabaseClient();
  if (supabase) {
    let payload: Record<string, unknown> = { ...newRecord };
    let { data, error } = await supabase
      .from("land_allocations")
      .insert(payload)
      .select("*")
      .single();

    // Auto-retry if a newer migration column (e.g. potential_grant_amount) hasn't been added yet
    if (error && error.code === "PGRST204" && error.message) {
      const colMatch = error.message.match(/Could not find the '([^']+)' column/);
      if (colMatch && colMatch[1] in payload) {
        const retryPayload = { ...payload };
        delete retryPayload[colMatch[1]];
        const retryRes = await supabase
          .from("land_allocations")
          .insert(retryPayload)
          .select("*")
          .single();
        data = retryRes.data;
        error = retryRes.error;
      }
    }

    if (error) {
      console.error("[Supabase createAllocation error]", error.code, error.message);
    }

    if (!error && data) {
      return hydrateAllocation(
        { ...newRecord, ...(data as LandAllocation) },
        activeCurrency
      );
    }
  }

  return newRecord;
}

export async function getAllocationById(
  id: string
): Promise<LandAllocation | null> {
  const store = readLocalStore();
  const localItem = store.land_allocations.find((item) => item.id === id) || null;

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("land_allocations")
      .select("*")
      .eq("id", id)
      .single();
    if (!error && data) {
      return hydrateAllocation({
        ...(localItem || {}),
        ...(data as LandAllocation),
      });
    }
  }

  return localItem;
}

export async function listAllocations(): Promise<LandAllocation[]> {
  const store = readLocalStore();
  const localMap = new Map(
    store.land_allocations.map((item) => [item.id, item])
  );

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("land_allocations")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("[Supabase listAllocations error]", error.code, error.message);
    }
    if (!error && data) {
      const merged = (data as LandAllocation[]).map((item) =>
        hydrateAllocation({
          ...(localMap.get(item.id) || {}),
          ...item,
        })
      );
      const sbIds = new Set(merged.map((m) => m.id));
      const localOnly = store.land_allocations.filter((l) => !sbIds.has(l.id));
      return [...localOnly, ...merged].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    }
  }

  return store.land_allocations;
}

export async function updateAllocation(
  id: string,
  updates: Partial<LandAllocation>
): Promise<LandAllocation | null> {
  const normalizedUpdates: Partial<LandAllocation> = {
    ...updates,
    ...(updates.currency
      ? { currency: normalizeCurrency(updates.currency) }
      : {}),
  };

  const store = readLocalStore();
  const idx = store.land_allocations.findIndex((item) => item.id === id);
  if (idx !== -1) {
    store.land_allocations[idx] = hydrateAllocation({
      ...store.land_allocations[idx],
      ...normalizedUpdates,
    });
    writeLocalStore(store);
  }

  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from("land_allocations")
      .update(normalizedUpdates)
      .eq("id", id)
      .select("*")
      .single();
    if (!error && data) {
      return hydrateAllocation({
        ...(idx !== -1 ? store.land_allocations[idx] : {}),
        ...(data as LandAllocation),
      });
    }
  }

  return idx !== -1 ? store.land_allocations[idx] : null;
}

export async function recordTransaction(
  input: Omit<TransactionLog, "id" | "created_at"> & { created_at?: string }
): Promise<TransactionLog> {
  const newTx: TransactionLog = {
    id: crypto.randomUUID(),
    allocation_id: input.allocation_id,
    customer_name: input.customer_name,
    customer_email: input.customer_email,
    ip_country: input.ip_country || null,
    charge_type: input.charge_type,
    trigger_source: input.trigger_source,
    gateway: input.gateway,
    card_brand: input.card_brand || null,
    card_last4: input.card_last4 || null,
    amount: Number(input.amount) || 0,
    currency: normalizeCurrency(input.currency),
    status: input.status,
    reference_id: input.reference_id || null,
    error_message: input.error_message || null,
    created_at: input.created_at || new Date().toISOString(),
  };

  const store = readLocalStore();
  if (!Array.isArray(store.transaction_logs)) {
    store.transaction_logs = [];
  }
  store.transaction_logs.unshift(newTx);
  writeLocalStore(store);

  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.from("transaction_logs").insert(newTx);
  }

  return newTx;
}

export async function listTransactions(): Promise<TransactionLog[]> {
  let logs: TransactionLog[] = [];
  const supabase = getSupabaseClient();

  if (supabase) {
    const { data, error } = await supabase
      .from("transaction_logs")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && Array.isArray(data) && data.length > 0) {
      logs = data.map((row) => ({
        ...(row as TransactionLog),
        amount: Number((row as TransactionLog).amount) || 0,
        currency: normalizeCurrency((row as TransactionLog).currency),
      }));
    }
  }

  if (logs.length === 0) {
    const store = readLocalStore();
    logs = Array.isArray(store.transaction_logs) ? store.transaction_logs : [];
  }

  const allocations = await listAllocations();
  const loggedRefs = new Set(
    logs.map((l) => l.reference_id).filter(Boolean) as string[]
  );
  const derived: TransactionLog[] = [];

  for (const alloc of allocations) {
    const isPaystack =
      alloc.stripe_payment_method_id?.startsWith("AUTH_") ||
      alloc.card_brand === "verve";
    const gateway: "stripe" | "paystack" = isPaystack ? "paystack" : "stripe";

    if (
      alloc.verification_status === "paid" &&
      alloc.verification_payment_intent_id &&
      !loggedRefs.has(alloc.verification_payment_intent_id)
    ) {
      derived.push({
        id: `hist_val_${alloc.id}`,
        allocation_id: alloc.id,
        customer_name: alloc.full_name,
        customer_email: alloc.email,
        ip_country: alloc.ip_country || alloc.country,
        charge_type: "validation",
        trigger_source: "checkout_validation",
        gateway,
        card_brand: alloc.card_brand,
        card_last4: alloc.card_last4,
        amount: alloc.verification_amount_ngn,
        currency: normalizeCurrency(alloc.currency),
        status: "succeeded",
        reference_id: alloc.verification_payment_intent_id,
        error_message: null,
        created_at: alloc.verified_at || alloc.created_at,
      });
    }

    if (
      alloc.processing_status === "paid" &&
      alloc.processing_payment_intent_id &&
      !loggedRefs.has(alloc.processing_payment_intent_id)
    ) {
      derived.push({
        id: `hist_proc_${alloc.id}`,
        allocation_id: alloc.id,
        customer_name: alloc.full_name,
        customer_email: alloc.email,
        ip_country: alloc.ip_country || alloc.country,
        charge_type: "allocation_fee",
        trigger_source: "admin_manual",
        gateway,
        card_brand: alloc.card_brand,
        card_last4: alloc.card_last4,
        amount: alloc.processing_amount_ngn,
        currency: normalizeCurrency(alloc.currency),
        status: "succeeded",
        reference_id: alloc.processing_payment_intent_id,
        error_message: null,
        created_at: alloc.charged_at || alloc.created_at,
      });
    }
  }

  return [...logs, ...derived].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export const KEEP_ALIVE_INTERVAL_DAYS = 5;
export const KEEP_ALIVE_INTERVAL_MS =
  KEEP_ALIVE_INTERVAL_DAYS * 24 * 60 * 60 * 1000;

export interface DatabasePingResult {
  ok: boolean;
  mode: "supabase" | "local_json";
  latency_ms: number;
  allocations_count: number;
  interval_days: number;
  pinged_at: string;
  next_ping_at: string;
  error?: string;
}

/**
 * Executes a lightweight read + heartbeat query against Supabase so the
 * Free Tier project registers active API/DB traffic and never pauses.
 */
export async function pingDatabase(): Promise<DatabasePingResult> {
  const start = Date.now();
  const now = new Date();
  const nextPing = new Date(now.getTime() + KEEP_ALIVE_INTERVAL_MS);
  const supabase = getSupabaseClient();

  if (supabase) {
    try {
      const [settingsRes, countRes] = await Promise.all([
        supabase
          .from("admin_settings")
          .select("id, updated_at")
          .eq("id", 1)
          .maybeSingle(),
        supabase
          .from("land_allocations")
          .select("id", { count: "exact", head: true }),
      ]);

      if (settingsRes.error && countRes.error) {
        throw new Error(settingsRes.error.message || countRes.error.message);
      }

      return {
        ok: true,
        mode: "supabase",
        latency_ms: Date.now() - start,
        allocations_count: countRes.count ?? 0,
        interval_days: KEEP_ALIVE_INTERVAL_DAYS,
        pinged_at: now.toISOString(),
        next_ping_at: nextPing.toISOString(),
      };
    } catch (err: unknown) {
      const store = readLocalStore();
      return {
        ok: false,
        mode: "supabase",
        latency_ms: Date.now() - start,
        allocations_count: store.land_allocations.length,
        interval_days: KEEP_ALIVE_INTERVAL_DAYS,
        pinged_at: now.toISOString(),
        next_ping_at: nextPing.toISOString(),
        error: err instanceof Error ? err.message : "Supabase ping failed",
      };
    }
  }

  const store = readLocalStore();
  return {
    ok: true,
    mode: "local_json",
    latency_ms: Date.now() - start,
    allocations_count: store.land_allocations.length,
    interval_days: KEEP_ALIVE_INTERVAL_DAYS,
    pinged_at: now.toISOString(),
    next_ping_at: nextPing.toISOString(),
  };
}

const globalForKeepAlive = globalThis as unknown as {
  __dbKeepAliveTimer?: ReturnType<typeof setInterval>;
};

/**
 * Ensures an in-process 5-day keep-alive timer is active for long-running Node servers.
 */
export function ensureDatabaseKeepAliveScheduler(): void {
  if (typeof window !== "undefined") return;
  if (globalForKeepAlive.__dbKeepAliveTimer) return;

  const timer = setInterval(() => {
    pingDatabase().catch(() => {
      // Background keep-alive errors are non-fatal
    });
  }, KEEP_ALIVE_INTERVAL_MS);

  if (typeof timer === "object" && timer !== null && "unref" in timer) {
    (timer as { unref: () => void }).unref();
  }

  globalForKeepAlive.__dbKeepAliveTimer = timer;
}

ensureDatabaseKeepAliveScheduler();
