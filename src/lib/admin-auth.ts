import crypto from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "destroyer_admin_session";

function getExpectedCredentials() {
  const email = (process.env.ADMIN_EMAIL || "admin@emeraldacres.com").trim();
  const password = (process.env.ADMIN_PASSWORD || "Destroyer@2026").trim();
  return { email, password };
}

export function computeAdminSessionToken(): string {
  const { email, password } = getExpectedCredentials();
  return crypto
    .createHash("sha256")
    .update(`destroyer_session:${email.toLowerCase()}:${password}`)
    .digest("hex");
}

export function verifyAdminCredentials(
  inputEmail: string,
  inputPassword: string
): boolean {
  const { email, password } = getExpectedCredentials();
  return (
    inputEmail.trim().toLowerCase() === email.toLowerCase() &&
    inputPassword === password
  );
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return false;
  return token === computeAdminSessionToken();
}
