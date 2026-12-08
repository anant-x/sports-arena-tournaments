import { NextResponse } from "next/server";
import { hasDatabase } from "../../../lib/db";
import { confirmCapturedPayment, createPayment, registrationMatchesTournament } from "../../../lib/platformRepository";
import { isCapturedPayment, readCheckout } from "../../../lib/paymentVerification.mjs";
import { verifyRazorpaySignature } from "../../../lib/security";
import { getTournament } from "../../../lib/tournament";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (error, status) => NextResponse.json({ error }, { status });
const success = (payment) => NextResponse.json({ databaseConfigured: hasDatabase(), payment });

export async function POST(request) {
  try {
    const payload = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object") return fail("Invalid payment request.", 400);

    if (payload.intent === "upi") {
      const tournament = getTournament(payload.tournamentSlug);
      const registrationId = payload.registrationId || null;
      if (!tournament ||
          (registrationId && (typeof registrationId !== "string" || registrationId.length > 100)) ||
          !(await registrationMatchesTournament(registrationId, tournament.slug))) {
        return fail("Registration or tournament not found.", 404);
      }
      return success(await createPayment({
        registrationId,
        tournamentSlug: tournament.slug,
        amount: tournament.advanceAmount * 100,
        currency: tournament.currency || "INR",
        provider: "upi",
        status: "upi_pending_verification",
        mode: "upi"
      }));
    }

    if (payload.intent !== "razorpay") return fail("Invalid payment request.", 400);
    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const order = readCheckout(payload.checkoutToken, keySecret);
    const { providerPaymentId: paymentId, signature } = payload;
    if (!keyId || !order || payload.providerOrderId !== order.providerOrderId ||
        typeof paymentId !== "string" || !/^pay_[A-Za-z0-9]{1,64}$/.test(paymentId) ||
        typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature) ||
        !verifyRazorpaySignature({ orderId: order.providerOrderId, paymentId, signature })) {
      return fail("Could not verify this checkout.", 400);
    }

    const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) return fail("Could not check payment status with Razorpay.", 502);
    if (!isCapturedPayment(await response.json(), order, paymentId)) {
      return fail("Payment has not been captured for this order. Contact the organizer before paying again.", 409);
    }

    const payment = await confirmCapturedPayment(order, paymentId);
    return payment ? success(payment) : fail("Payment could not be matched to its original order.", 409);
  } catch {
    return fail("Could not record payment. Please contact the organizer.", 500);
  }
}
