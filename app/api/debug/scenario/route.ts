import { NextRequest, NextResponse } from "next/server";
import { setDemoScenario } from "@/lib/utils/timeUtils";
import { updateSuggestionStatus, getAllActiveSuggestions } from "@/lib/db/queries/suggestions";
import { getDb } from "@/lib/db/client";
import { triggerImmediateTick, broadcastClearAll } from "@/lib/triggers/triggerLoop";
import { upsertCooldown } from "@/lib/db/queries/feedback";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const { scenario } = await request.json();

    // Clear all suggestions and feedback so hasConfirmedSuggestionToday() doesn't block re-evaluation
    const db = getDb();
    db.prepare(`DELETE FROM suggestions`).run();
    db.prepare(`DELETE FROM feedback`).run();

    // Safety: expire anything that slipped through the DELETE
    const active = getAllActiveSuggestions();
    for (const s of active) {
      updateSuggestionStatus(s.id, "expired");
    }

    // Reset cooldowns so the trigger can fire immediately
    upsertCooldown("ride", 0, "ignored");
    upsertCooldown("food", 0, "ignored");

    // Clear UI
    broadcastClearAll();

    // Clear any time override (no-op in production)
    setDemoScenario(scenario);

    // Trigger an immediate evaluation (fire-and-forget so UI responds instantly)
    triggerImmediateTick();

    return NextResponse.json({ ok: true, scenario });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
