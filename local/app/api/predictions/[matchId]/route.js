import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getPredictionMatchState } from "../../../../lib/predictions";
import { getUserBySessionToken } from "../../../../lib/platformRepository";
import { SESSION_COOKIE } from "../../../../lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const token = cookies().get(SESSION_COOKIE)?.value || "";
    const user = await getUserBySessionToken(token);
    const state = await getPredictionMatchState(params.matchId, user?.id || "");

    if (!state) {
      return NextResponse.json({ error: "Prediction match not found." }, { status: 404 });
    }

    return NextResponse.json({ ...state, user });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not load prediction match." }, { status: 500 });
  }
}
