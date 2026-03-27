import { NextResponse } from "next/server";
import {
  launchLoginFlow,
  isSessionValid,
  hasStorageState,
} from "@/lib/scraper/browserManager";

export const runtime = "nodejs";

/** GET /api/uber/auth — check if Uber session is active */
export async function GET() {
  try {
    const hasSession = hasStorageState();
    let valid = false;

    if (hasSession) {
      valid = await isSessionValid();
    }

    return NextResponse.json({
      authenticated: valid,
      hasStoredSession: hasSession,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

/** POST /api/uber/auth — launch headed browser for user to log in */
export async function POST() {
  try {
    const success = await launchLoginFlow();

    if (success) {
      return NextResponse.json({
        success: true,
        message: "Uber login successful. Session saved.",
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
