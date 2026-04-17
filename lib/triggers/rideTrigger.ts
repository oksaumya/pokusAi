import { v4 as uuidv4 } from "uuid";
import { analyzeRidePattern } from "../analysis/ridePatternAnalyzer";
import { getTrafficData } from "../live/trafficClient";
import { getRidePlatformOptionsWithLive } from "../live/pricing";
import { isCoolingDown, setCooldown } from "./cooldownManager";
import { getActiveSuggestion, insertSuggestion, hasConfirmedSuggestionToday } from "../db/queries/suggestions";
import { getSchedulesForDay, getRideEvents } from "../db/queries/rides";
import { broadcast } from "./suggestionQueue";
import { logger } from "../utils/logger";
import type { CurrentTime } from "../utils/timeUtils";
import { minutesOfDay } from "../utils/timeUtils";
import { analyzePattern, generateReasoning } from "../ai/mlServiceClient";

const CONFIDENCE_THRESHOLD = 0.55;
const CALENDAR_BOOST = 0.15;
const TRAFFIC_BOOST = 0.10;
const SUGGESTION_TTL_MS = 20 * 60 * 1000;

export async function evaluateRideTrigger(now: CurrentTime): Promise<void> {
  // 1. Cooldown check
  if (isCoolingDown("ride", now.timestamp)) {
    logger.debug("rideTrigger", "Cooling down, skipping");
    return;
  }

  // 2. Already active suggestion?
  if (getActiveSuggestion("ride")) {
    logger.debug("rideTrigger", "Active suggestion exists, skipping");
    return;
  }

  // 3. Already confirmed today in this window?
  if (hasConfirmedSuggestionToday("ride", now.todayStart)) {
    logger.debug("rideTrigger", "Already confirmed ride today, skipping");
    return;
  }

  // 4. Check recurring schedules (calendar signal)
  const schedules = getSchedulesForDay(now.dayOfWeek);
  const queryMinutes = minutesOfDay(now.hour, now.minute);

  let calendarSignal: { origin: string; dest: string; rideType: string } | null = null;
  for (const sched of schedules) {
    const schedMinutes = minutesOfDay(sched.hour, sched.minute);
    if (Math.abs(schedMinutes - queryMinutes) <= 30) {
      calendarSignal = {
        origin: sched.origin_label,
        dest: sched.dest_label,
        rideType: sched.ride_type,
      };
      logger.debug("rideTrigger", `Calendar signal: ${sched.label}`);
      break;
    }
  }

  // 5. Pattern analysis — run TS analyser once (used as fallback and for origin/dest/rideType)
  const tsPattern = analyzeRidePattern(now.dayOfWeek, now.hour, now.minute, now.timestamp);
  let confidence = 0;
  let matchCount = 0;

  const rideEvents = getRideEvents();
  const mlResult = await analyzePattern(
    rideEvents.map((e) => ({
      timestamp_ms: e.timestamp,
      day_of_week: e.day_of_week,
      hour: e.hour,
      minute: e.minute,
    })),
    now.dayOfWeek,
    now.hour,
    now.minute,
    now.timestamp
  );

  if (mlResult) {
    confidence = mlResult.confidence;
    matchCount = mlResult.match_count;
    logger.info("rideTrigger", `[python] confidence=${confidence.toFixed(2)}, matches=${matchCount}`);
  } else {
    // Fallback: use the already-computed TS pattern
    confidence = tsPattern.confidence;
    matchCount = tsPattern.matchCount;
    logger.warn("rideTrigger", `[ts fallback] Python ML unavailable, confidence=${confidence.toFixed(2)}`);
  }

  // Calendar boost
  if (calendarSignal) {
    confidence = Math.min(confidence + CALENDAR_BOOST, 1.0);
  }

  if (confidence < CONFIDENCE_THRESHOLD && !calendarSignal) {
    logger.info(
      "rideTrigger",
      `No ride pattern found: confidence=${confidence.toFixed(2)} (threshold=${CONFIDENCE_THRESHOLD}), ` +
      `matches=${matchCount}. ${matchCount === 0
        ? "No historical rides found for this day/time window in the last 60 days."
        : `Found ${matchCount} past ride(s) but confidence is too low to suggest — the pattern is not strong enough yet.`}`
    );
    return;
  }
  if (matchCount === 0 && !calendarSignal) {
    logger.info(
      "rideTrigger",
      "No ride pattern found: 0 matching rides for this day/time in history and no calendar schedule. " +
      "Import more ride data or add a recurring schedule to enable suggestions."
    );
    return;
  }

  // 6. Origin / dest / rideType — from TS pattern or calendar signal
  const origin = tsPattern.matchCount > 0 ? tsPattern.preferredOrigin : (calendarSignal?.origin ?? "Home");
  const dest = tsPattern.matchCount > 0 ? tsPattern.preferredDest : (calendarSignal?.dest ?? "Office");
  const rideType = tsPattern.preferredRideType || calendarSignal?.rideType || "cab";

  // 7. Traffic
  const traffic = await getTrafficData(origin, dest, now.timestamp);
  const dayLabel = now.isWeekday ? "weekday" : "weekend";
  const timeLabel = now.hour < 12 ? "morning" : now.hour < 17 ? "afternoon" : "evening";

  let reasonCode = "time_pattern";
  let templateReason: string;

  if (calendarSignal && matchCount === 0) {
    reasonCode = "calendar_schedule";
    templateReason = `You have a recurring ${calendarSignal.dest} trip scheduled around this time.`;
  } else if (traffic.delayMinutes > 15) {
    confidence = Math.min(confidence + TRAFFIC_BOOST, 1.0);
    reasonCode = "traffic_deviation";
    templateReason = `You usually ride to ${dest} on ${dayLabel} mornings. Traffic is ${traffic.delayMinutes} min heavier than usual — leaving soon keeps you on schedule.`;
  } else {
    templateReason = `You've taken a ride to ${dest} on ${matchCount} recent ${dayLabel} ${timeLabel}s around this time.`;
  }

  // 8. LLM reasoning via Python service
  const reasonDetail = await generateReasoning(
    {
      type: "ride",
      dest,
      origin,
      match_count: matchCount,
      confidence,
      day_label: dayLabel,
      time_label: timeLabel,
      traffic_delay_min: traffic.delayMinutes,
      has_calendar_signal: !!calendarSignal,
    },
    templateReason
  );

  // 9. Platform comparison
  const platforms = await getRidePlatformOptionsWithLive(origin, dest, now.hour, now.timestamp);
  const recommended = platforms.reduce((best, p) =>
    p.surgeMultiplier < best.surgeMultiplier ? p :
    p.surgeMultiplier === best.surgeMultiplier && p.price < best.price ? p : best
  );

  const departureDate = new Date(now.timestamp + traffic.recommendedLeadMinutes * 60_000);
  const h = departureDate.getHours();
  const departureTime = `${h % 12 || 12}:${String(departureDate.getMinutes()).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;

  const payload = {
    origin, dest, rideType, departureTime,
    tripDurationMin: traffic.durationMin,
    trafficDelayMin: traffic.delayMinutes,
    platforms,
    recommendedPlatform: recommended.platform,
    dataSource: traffic.dataSource,
  };

  const suggestion = {
    id: uuidv4(),
    type: "ride" as const,
    created_at: now.timestamp,
    expires_at: now.timestamp + SUGGESTION_TTL_MS,
    payload: JSON.stringify(payload),
    status: "active",
    confidence,
    reason_code: reasonCode,
    reason_detail: reasonDetail,
  };

  insertSuggestion(suggestion);
  setCooldown("ride", now.timestamp, "active");
  broadcast({ type: "ride", action: "new", suggestion: { ...suggestion, payload } });

  logger.info("rideTrigger", `Created suggestion: ${dest}, confidence=${confidence.toFixed(2)}, reason=${reasonCode}`);
}
