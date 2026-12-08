import { randomUUID } from "node:crypto";
import { signCheckout } from "../../../lib/paymentVerification.mjs";
import { NextResponse } from "next/server";
import { hasDatabase } from "../../../lib/db";
import { createPayment, registrationMatchesTournament } from "../../../lib/platformRepository";
import { getTournament, isRegistrationOpen } from "../../../lib/tournament";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const payload = await request.json().catch(() => null);
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ error: "Invalid payment request." }, { status: 400 });
  }
  const tournament = getTournament(payload.tournamentSlug);

  if (!tournament) {
    return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
  }

  if (!isRegistrationOpen(tournament)) {
    return NextResponse.json({ error: "Registration is closed." }, { status: 409 });
  }

  const registrationId = payload.registrationId || null;
  if ((registrationId && (typeof registrationId !== "string" || registrationId.length > 100)) ||
      !(await registrationMatchesTournament(registrationId, tournament.slug))) {
    return NextResponse.json({ error: "Registration not found for this tournament." }, { status: 404 });
  }

  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const amount = tournament.advanceAmount * 100;
  const currency = tournament.currency || "INR";

  if (!keyId || !keySecret) {
    const payment = await createPayment({
      registrationId,
      tournamentSlug: tournament.slug,
      amount,
      currency,
      status: "demo_created",
      mode: "demo",
      raw: {
        reason: "Razorpay keys are not configured.",
        payer: payload.payer || {}
      }
    });

    return NextResponse.json({
      demoMode: true,
      databaseConfigured: hasDatabase(),
      paymentId: payment.id,
      amount,
      currency,
      message: "Razorpay keys are not configured. Demo payment mode enabled."
    });
  }

  const receipt = `tth_${randomUUID()}`;
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      amount,
      currency,
      receipt,
      notes: {
        tournamentSlug: tournament.slug,
        tournamentName: tournament.name,
        registrationId: registrationId || "direct-payment",
        payerName: payload.payer?.name || "",
        payerEmail: payload.payer?.email || "",
        payerPhone: payload.payer?.phone || ""
      }
    })
  });

  if (!response.ok) {
    return NextResponse.json({ error: "Could not create Razorpay order" }, { status: 502 });
  }

  const order = await response.json();
  if (typeof order.id !== "string" || order.amount !== amount || order.currency !== currency) {
    return NextResponse.json({ error: "Razorpay returned an unexpected order." }, { status: 502 });
  }

  const payment = await createPayment({
    registrationId,
    tournamentSlug: tournament.slug,
    amount: order.amount,
    currency: order.currency,
    providerOrderId: order.id,
    status: "created",
    mode: "live",
    raw: order
  });

  const checkoutToken = signCheckout({
    id: payment.id, registrationId, tournamentSlug: tournament.slug, amount, currency,
    providerOrderId: order.id
  }, keySecret);

  return NextResponse.json({
    checkoutToken,
    orderId: order.id,
    paymentId: payment.id,
    databaseConfigured: hasDatabase(),
    keyId,
    amount: order.amount,
    currency: order.currency,
    receipt: order.receipt
  });
}
