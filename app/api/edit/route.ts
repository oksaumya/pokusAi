import { NextRequest, NextResponse } from "next/server";
import { updateSuggestionStatus } from "@/lib/db/queries/suggestions";
import { insertFeedback } from "@/lib/db/queries/feedback";
import { setCooldown } from "@/lib/triggers/cooldownManager";
import { broadcast } from "@/lib/triggers/suggestionQueue";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { suggestionId, type, editedPayload } = await request.json();
    if (!suggestionId || !type) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const now = Date.now();
    updateSuggestionStatus(suggestionId, "confirmed");
    insertFeedback({
      suggestion_id: suggestionId,
      action: "edited",
      edited_payload: JSON.stringify(editedPayload),
      timestamp: now,
    });
    setCooldown(type, now, "confirmed");

    broadcast({ type, action: "resolved", suggestionId });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
