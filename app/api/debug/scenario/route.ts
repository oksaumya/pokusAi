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

    // Clear all non-history suggestions (active, confirmed, expired from demo runs)
    // so hasConfirmedSuggestionToday() never blocks the demo trigger on repeated runs
    const db = getDb();
    db.prepare(`DELETE FROM suggestions`).run();
    db.prepare(`DELETE FROM feedback`).run();

    // Double-check active suggestions (shouldn't exist after DELETE, but be safe)
    const active = getAllActiveSuggestions();
    for (const s of active) {
      updateSuggestionStatus(s.id, "expired");
    }

    // Reset cooldowns so trigger can fire immediately
    upsertCooldown("ride", 0, "ignored");
    upsertCooldown("food", 0, "ignored");

    // Clear UI suggestions
    broadcastClearAll();

    // Set demo time override
    setDemoScenario(scenario);

    // Trigger an immediate evaluation (fire-and-forget so UI responds instantly)
    triggerImmediateTick();

    return NextResponse.json({ ok: true, scenario });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
