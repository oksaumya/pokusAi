import { getFoodHistoryForDay } from "../db/queries/food";
import {
  scoreEvents,
  computeConfidence,
  weightedMode,
  weightedPeakMinute,
  applyDismissalPenalty,
} from "./patternEngine";
import type { FoodPatternResult } from "./types";
import { getRecentDismissalCount } from "../db/queries/feedback";

const LOOKBACK_DAYS = 60;

export function analyzeFoodPattern(
  dayOfWeek: number,
  hour: number,
  minute: number,
  now: number
): FoodPatternResult {
  const since = now - LOOKBACK_DAYS * 86_400_000;
  const events = getFoodHistoryForDay(dayOfWeek, since);

  if (events.length === 0) {
    return emptyResult();
  }

  const scored = scoreEvents(events, hour, minute, now);

  // Only consider events within ±45 min of query time
  const relevant = scored.filter((e) => {
    const deltaMin = Math.abs(e.hour * 60 + e.minute - (hour * 60 + minute));
    return deltaMin <= 45;
  });

  const totalScore = relevant.reduce((s, e) => s + e.score, 0);
  let confidence = computeConfidence(totalScore);

  // Apply dismissal penalty
  const recentDismissals = getRecentDismissalCount("food", 7 * 86_400_000);
  confidence = applyDismissalPenalty(confidence, recentDismissals);

  if (relevant.length === 0) return emptyResult();

  const preferredRestaurantId = weightedMode(
    relevant.map((e) => ({ value: e.restaurant_id, score: e.score }))
  );

  // Get restaurant name from actual DB rows (works for both scraped and seeded data)
  const preferredRestaurantName = weightedMode(
    relevant
      .filter((e) => e.restaurant_id === preferredRestaurantId)
      .map((e) => ({ value: e.restaurant_name, score: e.score }))
  ) || preferredRestaurantId;

  const preferredPlatform = weightedMode(
    relevant.map((e) => ({ value: e.platform, score: e.score }))
  );
  const preferredCuisine = weightedMode(
    relevant.map((e) => ({ value: e.cuisine_type, score: e.score }))
  );
  const peakMinuteOfDay = weightedPeakMinute(relevant);

  // Get most frequent items for the preferred restaurant from actual order data
  const restaurantOrders = relevant.filter(
    (e) => e.restaurant_id === preferredRestaurantId
  );

  const itemCounts: Record<string, { count: number; price: number }> = {};
  for (const order of restaurantOrders) {
    try {
      const items = JSON.parse(order.items) as Array<{
        name: string;
        price: number;
      }>;
      for (const item of items) {
        if (!itemCounts[item.name]) {
          itemCounts[item.name] = { count: 0, price: item.price };
        }
        itemCounts[item.name].count += order.score;
      }
    } catch {
      // ignore parse errors
    }
  }

  const preferredItems = Object.entries(itemCounts)
    .sort(([, a], [, b]) => b.count - a.count)
    .slice(0, 3)
    .map(([name, { price }]) => ({ name, price }));

  // If no items parsed, create a generic entry from the order total
  if (preferredItems.length === 0 && restaurantOrders.length > 0) {
    const avgTotal = restaurantOrders.reduce((s, e) => s + e.total_amount, 0) / restaurantOrders.length;
    preferredItems.push({ name: `${preferredRestaurantName} order`, price: Math.round(avgTotal) });
  }

  const avgOrderValue =
    relevant.reduce((s, e) => s + e.total_amount, 0) / relevant.length;

  // Build human-readable window label
  const recentCount = 9; // look at last 9 occurrences
  const recentEvents = relevant.slice(0, recentCount);
  const restaurantInRecent = recentEvents.filter(
    (e) => e.restaurant_id === preferredRestaurantId
  ).length;
  const recentWindowLabel = `${restaurantInRecent} of the last ${Math.min(recentCount, recentEvents.length)}`;

  return {
    confidence,
    preferredRestaurantId,
    preferredRestaurantName,
    preferredItems,
    preferredPlatform,
    preferredCuisine,
    peakMinuteOfDay,
    matchCount: relevant.length,
    avgOrderValue,
    recentWindowLabel,
  };
}

function emptyResult(): FoodPatternResult {
  return {
    confidence: 0,
    preferredRestaurantId: "",
    preferredRestaurantName: "",
    preferredItems: [],
    preferredPlatform: "swiggy",
    preferredCuisine: "",
    peakMinuteOfDay: 0,
    matchCount: 0,
    avgOrderValue: 0,
    recentWindowLabel: "",
  };
}
