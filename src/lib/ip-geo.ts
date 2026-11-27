import { NextRequest } from "next/server";

export interface IpGeoInfo {
  ip_address: string;
  ip_country: string;
}

function isLocalhostIp(ip: string): boolean {
  return (
    !ip ||
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip === "::ffff:127.0.0.1" ||
    ip.startsWith("192.168.") ||
    ip.startsWith("10.")
  );
}

/**
 * Resolves the visitor's public IP address and country from request headers
 * and IP geolocation APIs when submitting the checkout / allocation form.
 */
export async function resolveClientIpAndCountry(
  req: NextRequest
): Promise<IpGeoInfo> {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const rawIp =
    (forwardedFor ? forwardedFor.split(",")[0].trim() : null) ||
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-real-ip") ||
    "";

  const edgeCountryHeader =
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("cf-ipcountry") ||
    "";

  // Query ip-api.com (or ipapi.co fallback). When running on localhost, omitting the IP
  // resolves the machine's actual public IP and country automatically.
  const targetLookupIp = isLocalhostIp(rawIp) ? "" : rawIp;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);

    const endpoint = targetLookupIp
      ? `http://ip-api.com/json/${encodeURIComponent(targetLookupIp)}?fields=status,country,countryCode,query`
      : `http://ip-api.com/json/?fields=status,country,countryCode,query`;

    const res = await fetch(endpoint, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json();
      if (data && data.status === "success" && data.country) {
        return {
          ip_address: data.query || rawIp || "127.0.0.1",
          ip_country: data.countryCode
            ? `${data.country} (${data.countryCode})`
            : data.country,
        };
      }
    }
  } catch {
    // Fallback if external lookup times out
  }

  return {
    ip_address: rawIp || "127.0.0.1",
    ip_country: edgeCountryHeader || "Unknown (Local Network)",
  };
}
