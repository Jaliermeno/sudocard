import { getAdminSettings } from "@/lib/db";
import { formatMoney, normalizeCurrency } from "@/lib/currency";
import { getGrantCategoryMeta, getLandZoneById } from "@/lib/land-zones";
import { AdminSettings, LandAllocation } from "@/types/allocation";

function escapeHtml(input: string | number | null | undefined): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function resolveTelegramConfig(override?: {
  botToken?: string;
  chatId?: string;
}): Promise<{
  enabled: boolean;
  botToken: string;
  chatId: string;
}> {
  const settings = await getAdminSettings();
  const botToken = (
    override?.botToken ??
    settings.telegram_bot_token ??
    process.env.TELEGRAM_BOT_TOKEN ??
    ""
  ).trim();
  const chatId = (
    override?.chatId ??
    settings.telegram_chat_id ??
    process.env.TELEGRAM_CHAT_ID ??
    ""
  ).trim();

  return {
    enabled: settings.telegram_alerts_enabled,
    botToken,
    chatId,
  };
}

/**
 * Low-level Telegram Bot API sender using HTML parse_mode.
 */
export async function sendTelegramAlert(
  htmlText: string,
  overrideConfig?: { botToken?: string; chatId?: string; force?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { enabled, botToken, chatId } =
      await resolveTelegramConfig(overrideConfig);

    if (!overrideConfig?.force && !enabled) {
      return { ok: false, error: "Telegram alerts are disabled in settings." };
    }

    if (
      !botToken ||
      !chatId ||
      botToken.includes("your_telegram_bot_token") ||
      chatId.includes("your_telegram_chat_id")
    ) {
      return {
        ok: false,
        error: "Telegram Bot Token or Chat ID is not configured yet.",
      };
    }

    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: htmlText,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data?.description || `Telegram API HTTP ${res.status}`,
      };
    }

    return { ok: true };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Telegram request failed",
    };
  }
}

/**
 * Alert: Triggered immediately when a new form submission is received (CAC Grant or Land Allocation).
 */
export async function notifyNewFormSubmission(
  allocation: LandAllocation
): Promise<void> {
  const currency = normalizeCurrency(allocation.currency);
  const isGrant = allocation.template_type === "grant_application";

  if (isGrant) {
    const catMeta = getGrantCategoryMeta(allocation.grant_category);
    const awardText = allocation.potential_grant_amount
      ? `${formatMoney(allocation.potential_grant_amount, currency)} (${currency})`
      : "Under Review";

    const message = [
      `📝 <b>NEW FORM SUBMISSION — CAC GRANT</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `👤 <b>Applicant:</b> ${escapeHtml(allocation.full_name)}`,
      allocation.bn_name
        ? `🏢 <b>Bank Name:</b> ${escapeHtml(allocation.bn_name)}`
        : null,
      allocation.bn_number
        ? `🔢 <b>BankNumber:</b> <code>${escapeHtml(allocation.bn_number)}</code>`
        : null,
      allocation.allocation_number
        ? `📋 <b>Allocation No:</b> <code>${escapeHtml(allocation.allocation_number)}</code>`
        : null,
      `🏷 <b>Grant Category:</b> ${escapeHtml(catMeta.name)}`,
      `🎁 <b>Potential Award:</b> <b>${escapeHtml(awardText)}</b>`,
      allocation.phone
        ? `📞 <b>SMS Phone:</b> <code>${escapeHtml(allocation.phone)}</code>`
        : null,
      allocation.state_of_residence
        ? `📍 <b>State:</b> ${escapeHtml(allocation.state_of_residence)}`
        : null,
      allocation.monthly_income !== null &&
        allocation.monthly_income !== undefined
        ? `💼 <b>Monthly Income:</b> ${escapeHtml(formatMoney(allocation.monthly_income, currency))} (${currency})`
        : null,
      `🌍 <b>IP Location:</b> ${escapeHtml(allocation.ip_country || "Unknown")} (<code>${escapeHtml(allocation.ip_address || "N/A")}</code>)`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `⏳ <b>Status:</b> Awaiting Admin Review & Selection Link`,
    ]
      .filter(Boolean)
      .join("\n");

    await sendTelegramAlert(message);
    return;
  }

  // Land Allocation submission
  const zone = getLandZoneById(allocation.land_zone);
  const plots = Math.round(allocation.acres * 6);

  const message = [
    `🏞 <b>NEW FORM SUBMISSION — LAND ALLOCATION</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Applicant:</b> ${escapeHtml(allocation.full_name)} (${escapeHtml(allocation.age)} yrs)`,
    `📧 <b>Email:</b> ${escapeHtml(allocation.email)}`,
    allocation.phone
      ? `📞 <b>Phone:</b> ${escapeHtml(allocation.phone)}`
      : null,
    `🌍 <b>Country:</b> ${escapeHtml(allocation.country)}`,
    `📍 <b>IP Location:</b> ${escapeHtml(allocation.ip_country || "Unknown")} (<code>${escapeHtml(allocation.ip_address || "N/A")}</code>)`,
    `💼 <b>Occupation:</b> ${escapeHtml(allocation.occupation)}`,
    `🏞 <b>Land Zone:</b> ${escapeHtml(zone.name)}`,
    `📐 <b>Allocation:</b> ${escapeHtml(allocation.acres)} Acres (~${escapeHtml(plots)} plots)`,
    `🎯 <b>Purpose:</b> ${escapeHtml(allocation.land_purpose)}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💳 <b>Card Validation Fee:</b> ${escapeHtml(formatMoney(allocation.verification_amount_ngn, currency))} (${currency})`,
    `💰 <b>Allocation Fee:</b> ${escapeHtml(formatMoney(allocation.processing_amount_ngn, currency))} (${currency})`,
    `🔗 <b>Checkout Link:</b> <code>/alloc/${escapeHtml(allocation.id)}</code>`,
  ]
    .filter(Boolean)
    .join("\n");

  await sendTelegramAlert(message);
}

/**
 * Alert 1: Triggered when a customer completes SetupIntent and pays the initial 100 card validation transaction.
 */
export async function notifyCardValidationTransaction(
  allocation: LandAllocation,
  settings: AdminSettings
): Promise<void> {
  const currency = normalizeCurrency(allocation.currency);
  const zone = getLandZoneById(allocation.land_zone);
  const nextStepText = !settings.auto_charge_enabled
    ? "Manual Admin Trigger (Awaiting Admin Charge Button)"
    : settings.charge_delay_seconds === 0
      ? "Immediate Off-Session Allocation Charge (0s)"
      : `Scheduled Auto-Charge in ${settings.charge_delay_seconds}s`;

  const message = [
    `🟢 <b>CARD VALIDATED &amp; 100 CHARGE PAID</b>`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👤 <b>Customer:</b> ${escapeHtml(allocation.full_name)} (${escapeHtml(allocation.age)} yrs)`,
    `🌍 <b>Selected Country:</b> ${escapeHtml(allocation.country)}`,
    `📍 <b>IP Country:</b> ${escapeHtml(allocation.ip_country || "Unknown")} (<code>${escapeHtml(allocation.ip_address || "N/A")}</code>)`,
    `📧 <b>Email:</b> ${escapeHtml(allocation.email)}`,
    allocation.phone ? `📞 <b>Phone:</b> ${escapeHtml(allocation.phone)}` : null,
    `🏞 <b>Land Zone:</b> ${escapeHtml(zone.name)}`,
    `📐 <b>Allocation:</b> ${escapeHtml(allocation.acres)} Acres (${escapeHtml(allocation.land_purpose)})`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `💳 <b>Saved Card:</b> ${escapeHtml((allocation.card_brand || "CARD").toUpperCase())} •••• ${escapeHtml(allocation.card_last4)}`,
    `💰 <b>Validation Paid:</b> <b>${escapeHtml(formatMoney(allocation.verification_amount_ngn, currency))} (${escapeHtml(currency)})</b>`,
    `🧾 <b>PaymentIntent:</b> <code>${escapeHtml(allocation.verification_payment_intent_id)}</code>`,
    `🔐 <b>SetupIntent:</b> <code>${escapeHtml(allocation.stripe_setup_intent_id)}</code>`,
    `⏳ <b>Next Allocation Fee (${escapeHtml(formatMoney(allocation.processing_amount_ngn, currency))}):</b> ${escapeHtml(nextStepText)}`,
  ]
    .filter(Boolean)
    .join("\n");

  await sendTelegramAlert(message);
}

/**
 * Alert 2: Triggered when the off-session allocation processing charge (e.g., 5,000 NGN / USD / GBP / EUR / UAW) succeeds or fails.
 */
export async function notifyAllocationChargeTransaction(params: {
  allocation: LandAllocation;
  triggerSource: "immediate" | "timer" | "admin_manual";
  success: boolean;
  error?: string;
}): Promise<void> {
  const { allocation, triggerSource, success, error } = params;
  const currency = normalizeCurrency(allocation.currency);
  const zone = getLandZoneById(allocation.land_zone);

  const triggerLabel =
    triggerSource === "immediate"
      ? "Immediate Auto-Charge (0s)"
      : triggerSource === "timer"
        ? "Scheduled Countdown Timer"
        : "Admin Manual Charge Button";

  if (success) {
    const message = [
      `💸 <b>OFF-SESSION ALLOCATION FEE CHARGED</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `👤 <b>Customer:</b> ${escapeHtml(allocation.full_name)}`,
      `🌍 <b>Selected Country:</b> ${escapeHtml(allocation.country)}`,
      `📍 <b>IP Country:</b> ${escapeHtml(allocation.ip_country || "Unknown")} (<code>${escapeHtml(allocation.ip_address || "N/A")}</code>)`,
      `🏞 <b>Land Zone:</b> ${escapeHtml(zone.name)} (${escapeHtml(allocation.acres)} Acres)`,
      `💳 <b>Card Billed:</b> ${escapeHtml((allocation.card_brand || "CARD").toUpperCase())} •••• ${escapeHtml(allocation.card_last4)}`,
      `💰 <b>Amount Charged:</b> <b>${escapeHtml(formatMoney(allocation.processing_amount_ngn, currency))} (${escapeHtml(currency)})</b>`,
      `⚡ <b>Trigger:</b> ${escapeHtml(triggerLabel)} (No OTP / Off-Session)`,
      `🧾 <b>PaymentIntent:</b> <code>${escapeHtml(allocation.processing_payment_intent_id)}</code>`,
    ].join("\n");

    await sendTelegramAlert(message);
  } else {
    const message = [
      `⚠️ <b>OFF-SESSION ALLOCATION CHARGE FAILED</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `👤 <b>Customer:</b> ${escapeHtml(allocation.full_name)} (${escapeHtml(allocation.email)})`,
      `💳 <b>Card:</b> ${escapeHtml((allocation.card_brand || "CARD").toUpperCase())} •••• ${escapeHtml(allocation.card_last4)}`,
      `💰 <b>Attempted Amount:</b> ${escapeHtml(formatMoney(allocation.processing_amount_ngn, currency))} (${escapeHtml(currency)})`,
      `⚡ <b>Trigger:</b> ${escapeHtml(triggerLabel)}`,
      `❌ <b>Reason:</b> ${escapeHtml(error || "Unknown error")}`,
    ].join("\n");

    await sendTelegramAlert(message);
  }
}
