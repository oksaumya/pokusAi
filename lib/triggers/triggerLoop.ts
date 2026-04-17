import { evaluateRideTrigger } from "./rideTrigger";
import { evaluateFoodTrigger } from "./foodTrigger";
import { expireOldSuggestions, getAllActiveSuggestions } from "../db/queries/suggestions";
import { broadcast } from "./suggestionQueue";
import { getCurrentTime } from "../utils/timeUtils";
import { logger } from "../utils/logger";
import { getRideCountsBySource } from "../db/queries/rides";
import { getFoodCountsBySource } from "../db/queries/food";

const INTERVAL_MS = 30_000; // 30 seconds
let loopStarted = false;
let intervalId: ReturnType<typeof setInterval> | null = null;

async function tick(): Promise<void> {
  try {
    // Prune expired suggestions first
    expireOldSuggestions();

    const now = getCurrentTime();
    logger.debug(
      "triggerLoop",
      `Tick: ${now.date.toLocaleTimeString()} (${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][now.dayOfWeek]})`
    );

    // Evaluate triggers in parallel so they don't block each other
    await Promise.all([
      evaluateRideTrigger(now).catch((err) =>
        logger.error("triggerLoop", "Ride trigger failed", err)
      ),
      evaluateFoodTrigger(now).catch((err) =>
        logger.error("triggerLoop", "Food trigger failed", err)
      ),
    ]);
  } catch (err) {
    logger.error("triggerLoop", "Tick error", err);
  }
}

export function startTriggerLoop(): void {
  if (loopStarted) {
    logger.warn("triggerLoop", "Loop already started, ignoring duplicate start");
    return;
  }
  loopStarted = true;

  logger.info("triggerLoop", "Starting trigger loop (30s interval)");

  // Run immediately on start
  tick();

  intervalId = setInterval(tick, INTERVAL_MS);
}

export function stopTriggerLoop(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    loopStarted = false;
    logger.info("triggerLoop", "Trigger loop stopped");
  }
}

// Called when user clicks "Evaluate now" — runs tick and broadcasts result
export async function triggerImmediateTick(): Promise<void> {
  logger.info("triggerLoop", "Immediate tick triggered");
  await tick();

  // Broadcast evaluation result so the UI knows the outcome
  const active = getAllActiveSuggestions();
  const rideCounts = getRideCountsBySource();
  const foodCounts = getFoodCountsBySource();

  const totalData = (rideCounts["scraped"] ?? 0) + (rideCounts["seeded"] ?? 0)
    + (foodCounts["scraped"] ?? 0) + (foodCounts["seeded"] ?? 0);

  let message: string | undefined;
  if (totalData === 0) {
    message = "No ride or food history data found. Import your Uber/Swiggy data or seed demo data to enable pattern-based suggestions.";
  } else if (active.length === 0) {
    message = "No suggestion generated — no strong patterns match the current day and time. Suggestions appear when your current time aligns with your historical ride/food ordering patterns.";
  }

  broadcast({
    type: "system",
    action: "evaluation_complete",
    evaluation: {
      rideCount: rideCounts["scraped"] ?? 0,
      foodCount: foodCounts["scraped"] ?? 0,
      suggestionGenerated: active.length > 0,
      ...(message && { message }),
    },
  });
}

// Also broadcast an "expired" event to clear stale suggestions from UI
export function broadcastClearAll(): void {
  broadcast({ type: "ride", action: "expired" });
  broadcast({ type: "food", action: "expired" });
}
