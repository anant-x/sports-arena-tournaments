import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../../lib/adminAuth";
import {
  completePredictionMatch,
  deletePredictionMatch,
  getPredictionMatchState,
  lockPredictionBall,
  openPredictionBall,
  scorePredictionBall,
  setPredictionInnings
} from "../../../../../lib/predictions";
import { getUserBySessionToken } from "../../../../../lib/platformRepository";
import { SESSION_COOKIE } from "../../../../../lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const state = await getPredictionMatchState(params.matchId);
    if (!state) {
      return NextResponse.json({ error: "Prediction match not found." }, { status: 404 });
    }
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not load prediction match." }, { status: 500 });
  }
}

export async function POST(request, { params }) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const token = cookies().get(SESSION_COOKIE)?.value || "";
    const user = await getUserBySessionToken(token);
    const payload = await request.json();
    let state;

    if (payload.action === "openBall") {
      state = await openPredictionBall(params.matchId);
    } else if (payload.action === "lockBall") {
      state = await lockPredictionBall(params.matchId);
    } else if (payload.action === "scoreBall") {
      state = await scorePredictionBall(params.matchId, payload.outcome, user?.id || null);
    } else if (payload.action === "setInnings") {
      state = await setPredictionInnings(params.matchId, payload.inningsNumber);
    } else if (payload.action === "completeMatch") {
      state = await completePredictionMatch(params.matchId);
    } else if (payload.action === "deleteMatch") {
      state = await deletePredictionMatch(params.matchId);
    } else {
      return NextResponse.json({ error: "Unsupported prediction admin action." }, { status: 400 });
    }

    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not update prediction match." }, { status: 400 });
  }
}
