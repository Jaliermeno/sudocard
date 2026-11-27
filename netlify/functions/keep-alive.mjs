/**
 * Netlify Scheduled Function — Runs every 5 days (0 0 */5 * *)
 * Keeps the Supabase Free Tier database active so it never pauses from inactivity.
 */
export default async function handler() {
  const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const results = {};

  // 1. Ping the Next.js /api/ping route if the Netlify site URL is available
  if (siteUrl) {
    try {
      const res = await fetch(`${siteUrl.replace(/\/$/, "")}/api/ping`, {
        method: "GET",
        headers: { "Cache-Control": "no-cache" },
      });
      results.apiPing = { status: res.status, ok: res.ok };
    } catch (err) {
      results.apiPingError = err instanceof Error ? err.message : String(err);
    }
  }

  // 2. Also query Supabase REST API directly as a guaranteed fallback
  if (supabaseUrl && supabaseKey) {
    try {
      const endpoint = `${supabaseUrl.replace(/\/$/, "")}/rest/v1/admin_settings?select=id,updated_at&limit=1`;
      const res = await fetch(endpoint, {
        method: "GET",
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
        },
      });
      results.supabaseDirect = { status: res.status, ok: res.ok };
    } catch (err) {
      results.supabaseDirectError =
        err instanceof Error ? err.message : String(err);
    }
  }

  console.log("[Netlify 5-Day Keep-Alive Ping]", JSON.stringify(results));

  return new Response(
    JSON.stringify({
      ok: true,
      interval_days: 5,
      timestamp: new Date().toISOString(),
      results,
    }),
    {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }
  );
}

export const config = {
  schedule: "0 0 */5 * *",
};
