import { test } from "node:test";
import assert from "node:assert/strict";
import { signCheckout, readCheckout, isCapturedPayment } from "../lib/paymentVerification.mjs";

const secret = "test-only-checkout-key";
const now = 1_800_000_000_000;
const order = {
  id: "payment-fixture",
  registrationId: "registration-fixture",
  providerOrderId: "order_fixture",
  tournamentSlug: "test-tournament",
  amount: 50000,
  currency: "INR"
};

test("checkout retains the original order and registration and expires after one hour", () => {
  const token = signCheckout(order, secret, now);
  assert.deepEqual(readCheckout(token, secret, now + 1), { ...order, expires: now + 3_600_000 });
  assert.equal(readCheckout(token, secret, now + 3_600_000), null);
  assert.equal(readCheckout(token, "another-test-key", now), null);
});

test("checkout rejects invalid token formats and an invalid signature", () => {
  const token = signCheckout(order, secret, now);
  const [payload, mac] = token.split(".");
  for (const invalid of [null, 1, payload, `${payload}.fake`, `${payload}.${mac}.extra`]) {
    assert.equal(readCheckout(invalid, secret, now), null);
  }
  const otherMac = (mac[0] === "A" ? "B" : "A") + mac.slice(1);
  assert.equal(readCheckout(`${payload}.${otherMac}`, secret, now), null);
});

test("only the expected fully captured payment can confirm checkout", () => {
  const payment = {
    id: "pay_fixture", order_id: order.providerOrderId, status: "captured", captured: true,
    amount: order.amount, currency: order.currency
  };
  assert.equal(isCapturedPayment(payment, order, payment.id), true);
  for (const mismatch of [
    { id: "another" }, { order_id: "another" }, { status: "authorized" }, { captured: false },
    { amount: 100 }, { currency: "USD" }
  ]) {
    assert.equal(isCapturedPayment({ ...payment, ...mismatch }, order, payment.id), false);
  }
});
