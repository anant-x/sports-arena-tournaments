export const ADMIN_COOKIE = "sports_arena_admin";

const MAX_AGE_SECONDS = 60 * 60 * 12;
const encoder = new TextEncoder();

function adminPassword() {
  return process.env.ADMIN_PASSWORD || "";
}

function sessionSecret() {
  return process.env.ADMIN_SESSION_SECRET || "";
}

function expiresAt(now) {
  return Math.floor(now / 1000) + MAX_AGE_SECONDS;
}

async function signingKey(secret, usage) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage]
  );
}

export function isAdminConfigured() {
  return Boolean(adminPassword() && sessionSecret());
}

export async function isValidAdminPassword(password) {
  if (!isAdminConfigured() || typeof password !== "string" || !password) {
    return false;
  }

  const secret = sessionSecret();
  const expected = await crypto.subtle.sign("HMAC", await signingKey(secret, "sign"), encoder.encode(adminPassword()));
  return crypto.subtle.verify("HMAC", await signingKey(secret, "verify"), expected, encoder.encode(password));
}

export async function createAdminSession(now = Date.now()) {
  if (!isAdminConfigured()) {
    throw new Error("Admin authentication is not configured.");
  }

  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const payload = `v1.${expiresAt(now)}.${nonce}`;
  const signature = await crypto.subtle.sign("HMAC", await signingKey(sessionSecret(), "sign"), encoder.encode(payload));
  const hex = Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${payload}.${hex}`;
}

export async function isValidAdminSession(value, now = Date.now()) {
  if (!isAdminConfigured() || typeof value !== "string") {
    return false;
  }

  const match = /^(v1\.(\d{1,12})\.[0-9a-f]{32})\.([0-9a-f]{64})$/.exec(value);
  if (!match || Number(match[2]) <= Math.floor(now / 1000)) {
    return false;
  }

  const [, payload, , hex] = match;
  const signature = Uint8Array.from(hex.match(/../g), (byte) => Number.parseInt(byte, 16));
  return crypto.subtle.verify("HMAC", await signingKey(sessionSecret(), "verify"), signature, encoder.encode(payload));
}

export function adminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS
  };
}
