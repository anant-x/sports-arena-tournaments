import { NextResponse } from "next/server";
import { ADMIN_COOKIE, isAdminConfigured, isValidAdminPassword, isValidAdminSession } from "./adminSession";

export async function requireAdmin(request) {
  if (!isAdminConfigured()) {
    return NextResponse.json({ error: "Admin authentication is not configured." }, { status: 503 });
  }

  const session = request.cookies.get(ADMIN_COOKIE)?.value;
  const provided = request.headers.get("x-admin-password");

  if (!(await isValidAdminSession(session)) && !(await isValidAdminPassword(provided))) {
    return NextResponse.json({ error: "Administrator authentication required." }, { status: 401 });
  }

  return null;
}
