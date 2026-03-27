import { NextResponse } from "next/server";
import {
  launchSwiggyLoginFlow,
  isSwiggySessionValid,
  hasSwiggySession,
} from "@/lib/scraper/swiggyAuth";

export const runtime = "nodejs";

/** GET /api/swiggy/auth — check if Swiggy session is active */
export async function GET() {
  try {
    const hasSession = hasSwiggySession();
    let valid = false;

    if (hasSession) {
      valid = await isSwiggySessionValid();
    }

    return NextResponse.json({
      authenticated: valid,
      hasStoredSession: hasSession,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

/** POST /api/swiggy/auth — launch headed browser for user to log in */
export async function POST() {
  try {
    const success = await launchSwiggyLoginFlow();

    if (success) {
      return NextResponse.json({
        success: true,
        message: "Swiggy login successful. Session saved.",
      });
    } else {
      return NextResponse.json(
        { success: false, message: "Login failed or timed out." },
        { status: 401 }
      );
    }
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
