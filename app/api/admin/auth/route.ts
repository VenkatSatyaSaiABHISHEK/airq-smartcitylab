import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getConfiguredAdminPins } from "@/lib/admin-env";

const COOKIE_NAME = "kscl_admin_session";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return NextResponse.json({ authenticated: token === "verified" });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { pin?: string };
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    const validPins = getConfiguredAdminPins();

    if (!pin || !validPins.includes(pin)) {
      return NextResponse.json(
        { error: "Invalid admin PIN" },
        { status: 401 }
      );
    }

    const res = NextResponse.json({ authenticated: true });
    res.cookies.set(COOKIE_NAME, "verified", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid request" },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.delete(COOKIE_NAME);
  return res;
}
