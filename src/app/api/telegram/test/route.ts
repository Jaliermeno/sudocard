import { NextRequest, NextResponse } from "next/server";
import { getAdminSettings, updateAdminSettings } from "@/lib/db";
import { formatMoney } from "@/lib/currency";
import { sendTelegramAlert } from "@/lib/telegram";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const botToken =
      typeof body.telegram_bot_token === "string"
        ? body.telegram_bot_token.trim()
        : undefined;
    const chatId =
      typeof body.telegram_chat_id === "string"
        ? body.telegram_chat_id.trim()
        : undefined;

    if (botToken !== undefined || chatId !== undefined) {
      await updateAdminSettings({
        ...(botToken !== undefined ? { telegram_bot_token: botToken } : {}),
        ...(chatId !== undefined ? { telegram_chat_id: chatId } : {}),
        telegram_alerts_enabled: true,
      });
    }

    const settings = await getAdminSettings();
    const message = [
      `🔔 <b>EMERALD ACRES TELEGRAM BOT CONNECTED</b>`,
      `━━━━━━━━━━━━━━━━━━━━`,
      `✅ Real-time transaction alerts are active.`,
      `💱 <b>Active Currency:</b> ${settings.currency}`,
      `💳 <b>Validation Charge:</b> ${formatMoney(settings.verification_amount_ngn, settings.currency)} (${settings.currency})`,
      `💰 <b>Global Processing Fee:</b> ${formatMoney(settings.processing_amount_ngn, settings.currency)} (${settings.currency})`,
      `⏱ <b>Auto-Charge Policy:</b> ${
        settings.auto_charge_enabled
          ? `${settings.charge_delay_seconds}s timer`
          : "Manual Admin Trigger"
      }`,
    ].join("\n");

    const result = await sendTelegramAlert(message, {
      botToken,
      chatId,
      force: true,
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "Failed to send Telegram test alert" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Test transaction alert delivered to your Telegram chat!",
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Telegram test failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
