import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getConfiguredAdminPins,
  getConfiguredKtopNodes,
} from "@/lib/admin-env";

export async function GET() {
  const cookieStore = await cookies();
  if (cookieStore.get("kscl_admin_session")?.value !== "verified") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ktopNodes = getConfiguredKtopNodes();
  const adminPinCount = getConfiguredAdminPins().length;

  return NextResponse.json(
    { ktopNodes, adminPinCount },
    { headers: { "Cache-Control": "no-store" } }
  );
}
