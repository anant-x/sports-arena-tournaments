import { NextResponse } from "next/server";
import { listPredictionMatches } from "../../../../lib/predictions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const matches = await listPredictionMatches();
    return NextResponse.json({ matches });
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not load prediction matches." }, { status: 500 });
  }
}
