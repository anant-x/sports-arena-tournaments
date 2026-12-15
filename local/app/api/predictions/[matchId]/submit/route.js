import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { submitPrediction } from "../../../../../lib/predictions";
import { getUserBySessionToken } from "../../../../../lib/platformRepository";
import { SESSION_COOKIE } from "../../../../../lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request, { params }) {
  try {
    const token = cookies().get(SESSION_COOKIE)?.value || "";
    const user = await getUserBySessionToken(token);

    if (!user) {
      return NextResponse.json({ error: "Login is required before predicting." }, { status: 401 });
    }

    const payload = await request.json();
    const state = await submitPrediction(params.matchId, user, payload.outcome);
    return NextResponse.json({ ...state, user });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not submit prediction." }, { status: 400 });
  }
}
