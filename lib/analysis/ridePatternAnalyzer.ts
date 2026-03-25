import { getRideHistoryForDayHour } from "../db/queries/rides";
import {
  scoreEvents,
  computeConfidence,
  weightedMode,
  weightedPeakMinute,
  applyDismissalPenalty,
} from "./patternEngine";
import type { PatternResult } from "./types";
import { getRecentDismissalCount } from "../db/queries/feedback";

const LOOKBACK_DAYS = 60;

export function analyzeRidePattern(
  dayOfWeek: number,
  hour: number,
  minute: number,
  now: number
): PatternResult {
  const since = now - LOOKBACK_DAYS * 86_400_000;
  const events = getRideHistoryForDayHour(dayOfWeek, since);

  if (events.length === 0) {
    return emptyResult();
  }

  const scored = scoreEvents(events, hour, minute, now);

  // Only consider events within ±45 min of query time for mode calculations
  const relevant = scored.filter((e) => {
    const deltaMin = Math.abs(e.hour * 60 + e.minute - (hour * 60 + minute));
    return deltaMin <= 45;
  });

  const totalScore = relevant.reduce((s, e) => s + e.score, 0);
  let confidence = computeConfidence(totalScore);

  // Apply dismissal penalty
  const recentDismissals = getRecentDismissalCount("ride", 7 * 86_400_000);
  confidence = applyDismissalPenalty(confidence, recentDismissals);

  if (relevant.length === 0) return emptyResult();

  const preferredOrigin = weightedMode(
    relevant.map((e) => ({ value: e.origin_label, score: e.score }))
  );
  const preferredDest = weightedMode(
    relevant.map((e) => ({ value: e.dest_label, score: e.score }))
  );
  const preferredPlatform = weightedMode(
    relevant.map((e) => ({ value: e.platform, score: e.score }))
  );
  const preferredRideType = weightedMode(
    relevant.map((e) => ({ value: e.ride_type, score: e.score }))
  );
  const peakMinuteOfDay = weightedPeakMinute(relevant);

  return {
    confidence,
    preferredOrigin,
    preferredDest,
    preferredPlatform,
    preferredRideType,
    peakMinuteOfDay,
    matchCount: relevant.length,
  };
}

function emptyResult(): PatternResult {
  return {
    confidence: 0,
    preferredOrigin: "Home",
    preferredDest: "Office",
    preferredPlatform: "uber",
    preferredRideType: "cab",
    peakMinuteOfDay: 9 * 60,
    matchCount: 0,
  };
}
