// Core recency-weighted frequency scorer
// Used by both ride and food pattern analyzers

export interface ScoredEvent {
  score: number;
}

interface BaseEvent {
  timestamp: number;
  hour: number;
  minute: number;
}

/**
 * Compute recency-weighted, time-proximity-weighted scores for a list of events
 * relative to a query time.
 *
 * recency_weight = exp(-0.05 * age_days)         // half-life ~14 days
 * time_weight    = exp(-0.5 * (delta_min/20)^2)  // Gaussian σ=20min
 * score          = recency_weight * time_weight
 */
export function scoreEvents<T extends BaseEvent>(
  events: T[],
  queryHour: number,
  queryMinute: number,
  now: number
): Array<T & { score: number }> {
  const queryMinOfDay = queryHour * 60 + queryMinute;

  return events.map((event) => {
    const ageDays = (now - event.timestamp) / 86_400_000;
    const recencyWeight = Math.exp(-0.05 * ageDays);

    const eventMinOfDay = event.hour * 60 + event.minute;
    const deltaMin = Math.abs(eventMinOfDay - queryMinOfDay);
    const timeWeight = Math.exp(-0.5 * Math.pow(deltaMin / 20, 2));

    const score = recencyWeight * timeWeight;
    return { ...event, score } as T & { score: number };
  });
}

/**
 * Normalization constant: calibrated for WEEKLY patterns (same day, once/week).
 * 5-7 weekly occurrences with typical time offsets produce a total score of ~1.1-1.6.
 * With this constant (1.5), that yields confidence ~0.75-1.0 (above 0.65 threshold).
 * 1-2 sparse occurrences yield ~0.30-0.55 (below threshold).
 * Daily riders produce totals >>1.5 and are capped at 1.0.
 */
export const NORMALIZATION_CONSTANT = 1.5;

export function computeConfidence(totalScore: number): number {
  return Math.min(totalScore / NORMALIZATION_CONSTANT, 1.0);
}

/**
 * Weighted mode: find the most common value in an array, weighted by score.
 */
export function weightedMode(
  items: Array<{ value: string; score: number }>
): string {
  const totals: Record<string, number> = {};
  for (const { value, score } of items) {
    totals[value] = (totals[value] ?? 0) + score;
  }
  const entries = Object.entries(totals);
  if (entries.length === 0) return "";
  return entries.reduce((best, curr) => (curr[1] > best[1] ? curr : best))[0];
}

/**
 * Compute the score-weighted mean minute of day (peak time).
 */
export function weightedPeakMinute(
  events: Array<{ hour: number; minute: number; score: number }>
): number {
  const totalScore = events.reduce((s, e) => s + e.score, 0);
  if (totalScore === 0) return 0;
  const weightedSum = events.reduce(
    (s, e) => s + (e.hour * 60 + e.minute) * e.score,
    0
  );
  return Math.round(weightedSum / totalScore);
}

/**
 * For "dismissed confidence penalty":
 * If the user has dismissed 3+ suggestions of this type in the last 7 days,
 * reduce effective confidence by 0.15.
 */
export function applyDismissalPenalty(
  confidence: number,
  recentDismissals: number
): number {
  if (recentDismissals >= 3) {
    return Math.max(0, confidence - 0.15);
  }
  return confidence;
}
