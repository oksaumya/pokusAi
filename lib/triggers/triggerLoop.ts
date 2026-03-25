import { evaluateRideTrigger } from "./rideTrigger";
import { evaluateFoodTrigger } from "./foodTrigger";
import { expireOldSuggestions } from "../db/queries/suggestions";
import { broadcast } from "./suggestionQueue";
import { getCurrentTime } from "../utils/timeUtils";
import { logger } from "../utils/logger";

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

    // Evaluate triggers independently so one failure doesn't block the other
    await evaluateRideTrigger(now).catch((err) =>
      logger.error("triggerLoop", "Ride trigger failed", err)
    );
    await evaluateFoodTrigger(now).catch((err) =>
      logger.error("triggerLoop", "Food trigger failed", err)
    );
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

// Called when demo scenario changes — run a tick immediately
export async function triggerImmediateTick(): Promise<void> {
  logger.info("triggerLoop", "Immediate tick triggered by scenario change");
  await tick();
}

// Also broadcast an "expired" event to clear stale suggestions from UI
export function broadcastClearAll(): void {
  broadcast({ type: "ride", action: "expired" });
  broadcast({ type: "food", action: "expired" });
}
