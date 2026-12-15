import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/adminAuth";
import { adminPredictionData, createPredictionMatch } from "../../../../lib/predictions";
import { getUserBySessionToken } from "../../../../lib/platformRepository";
import { SESSION_COOKIE } from "../../../../lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const data = await adminPredictionData();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not load prediction admin data." }, { status: 500 });
  }
}

export async function POST(request) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) {
    return unauthorized;
  }

  try {
    const token = cookies().get(SESSION_COOKIE)?.value || "";
    const user = await getUserBySessionToken(token);
    const payload = await request.json();
    const state = await createPredictionMatch({ ...payload, createdBy: user?.id || null });
    return NextResponse.json(state);
  } catch (error) {
    return NextResponse.json({ error: error.message || "Could not create prediction match." }, { status: 400 });
  }
}
