import { createHmac, timingSafeEqual } from "node:crypto";

function digest(secret, payload) {
  return createHmac("sha256", secret).update("sports-arena:checkout:v1:").update(payload).digest();
}

export function signCheckout(order, secret, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ ...order, expires: now + 60 * 60 * 1000 })).toString("base64url");
  return `${payload}.${digest(secret, payload).toString("base64url")}`;
}

export function readCheckout(token, secret, now = Date.now()) {
  if (!secret || typeof token !== "string" || token.length > 2048) return null;
  if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [payload, mac] = token.split(".");
  const actual = Buffer.from(mac, "base64url");
  if (!timingSafeEqual(actual, digest(secret, payload))) return null;
  try {
    const order = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return order.expires > now ? order : null;
  } catch {
    return null;
  }
}

export function isCapturedPayment(payment, order, paymentId) {
  return payment?.id === paymentId &&
    payment.order_id === order.providerOrderId &&
    payment.amount === order.amount &&
    payment.currency === order.currency &&
    payment.status === "captured" &&
    payment.captured === true;
}
