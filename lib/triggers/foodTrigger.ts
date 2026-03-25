import { v4 as uuidv4 } from "uuid";
import { analyzeFoodPattern } from "../analysis/foodPatternAnalyzer";
import { getFoodPlatformOptions, getFoodDeliveryMeta } from "../live/pricingMock";
import { isCoolingDown, setCooldown } from "./cooldownManager";
import { getActiveSuggestion, insertSuggestion, hasConfirmedSuggestionToday } from "../db/queries/suggestions";
import { getAvgDeliveryMinForRestaurant, getFoodEvents } from "../db/queries/food";
import { broadcast } from "./suggestionQueue";
import { logger } from "../utils/logger";
import type { CurrentTime } from "../utils/timeUtils";
import { minutesOfDay } from "../utils/timeUtils";
import { RESTAURANTS } from "../seed/patterns";
import { analyzePattern, generateReasoning } from "../ai/mlServiceClient";

const CONFIDENCE_THRESHOLD = 0.65;
const LOOKAHEAD_MIN = 20;   // suggest up to 20 min before typical order time
const LOOKBEHIND_MIN = 5;   // still suggest up to 5 min after typical order time
const DELAY_THRESHOLD_MIN = 12;
const SUGGESTION_TTL_MS = 25 * 60 * 1000;

export async function evaluateFoodTrigger(now: CurrentTime): Promise<void> {
  // 1. Cooldown check
  if (isCoolingDown("food", now.timestamp)) {
    logger.debug("foodTrigger", "Cooling down, skipping");
    return;
  }

  // 2. Active suggestion guard
  if (getActiveSuggestion("food")) {
    logger.debug("foodTrigger", "Active food suggestion exists, skipping");
    return;
  }

  // 3. Already ordered today in this window?
  if (hasConfirmedSuggestionToday("food", now.todayStart)) {
    logger.debug("foodTrigger", "Already confirmed food today, skipping");
    return;
  }

  // 4. Pattern analysis — try Python ML service first, fall back to TS impl
  const pattern = analyzeFoodPattern(now.dayOfWeek, now.hour, now.minute, now.timestamp);
  let confidence = pattern.confidence;

  const foodEvents = getFoodEvents();
  const mlResult = await analyzePattern(
    foodEvents.map((e) => ({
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
    logger.info("foodTrigger", `[python] confidence=${confidence.toFixed(2)}, matches=${mlResult.match_count}`);
  } else {
    logger.warn("foodTrigger", `[ts fallback] Python ML unavailable, confidence=${confidence.toFixed(2)}`);
  }

  if (confidence < CONFIDENCE_THRESHOLD) {
    logger.debug("foodTrigger", `Confidence ${confidence.toFixed(2)} below threshold`);
    return;
  }

  // 5. Check lookahead window
  const currentMinutes = minutesOfDay(now.hour, now.minute);
  const peakMinutes = pattern.peakMinuteOfDay;
  const minutesToPeak = peakMinutes - currentMinutes;

  // Standard window: [peak - 20, peak + 5]
  let inWindow = minutesToPeak >= -LOOKBEHIND_MIN && minutesToPeak <= LOOKAHEAD_MIN;

  // 6. Delivery delay detection
  const histAvg = getAvgDeliveryMinForRestaurant(pattern.preferredRestaurantId);
  const deliveryMeta = getFoodDeliveryMeta(
    pattern.preferredRestaurantId,
    now.timestamp,
    histAvg
  );

  // If delivery is delayed, expand the window by 10 min (trigger earlier)
  if (deliveryMeta.isDelayed) {
    inWindow = minutesToPeak >= -LOOKBEHIND_MIN && minutesToPeak <= LOOKAHEAD_MIN + 10;
  }

  if (!inWindow) {
    logger.debug(
      "foodTrigger",
      `Not in window: currentMin=${currentMinutes}, peakMin=${peakMinutes}, delta=${minutesToPeak}`
    );
    return;
  }

  // 7. Build platform options for primary restaurant
  const platforms = getFoodPlatformOptions(
    pattern.preferredRestaurantId,
    pattern.preferredItems,
    now.timestamp,
    histAvg
  );

  // 8. Build alternatives (2 backup restaurants by order frequency, excluding primary)
  const alternativeRestaurantIds = getAlternativeRestaurants(
    pattern.preferredRestaurantId,
    now.dayOfWeek
  );

  const alternatives = alternativeRestaurantIds.map((restaurantId) => {
    const restaurant = RESTAURANTS.find((r) => r.id === restaurantId)!;
    const altHistAvg = getAvgDeliveryMinForRestaurant(restaurantId);
    const altPlatforms = getFoodPlatformOptions(
      restaurantId,
      restaurant.items.slice(0, 2),
      now.timestamp,
      altHistAvg
    );
    const bestAlt = altPlatforms[0]; // fastest
    return {
      restaurantId,
      restaurantName: restaurant.name,
      cuisine: restaurant.cuisine,
      platform: bestAlt.platform,
      displayName: bestAlt.displayName,
      items: bestAlt.items,
      totalPrice: bestAlt.totalPrice,
      deliveryEta: bestAlt.deliveryEta,
    };
  });

  // 9. Build reason
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayName = dayNames[now.dayOfWeek];
  const mealType = now.hour < 15 ? "lunch" : "dinner";

  let reasonCode = "meal_window";
  let templateReason: string;

  if (deliveryMeta.isDelayed) {
    reasonCode = "delivery_delay";
    templateReason = `You usually order ${pattern.preferredCuisine} on ${dayName} ${mealType}s. Delivery is ${deliveryMeta.delayMinutes} min longer than usual — ordering now keeps you on time.`;
  } else {
    templateReason = `You've ordered ${pattern.preferredCuisine} from ${pattern.preferredRestaurantName} on ${pattern.recentWindowLabel} ${dayName} ${mealType}s.`;
  }

  // LLM reasoning via Python service
  const reasonDetail = await generateReasoning(
    {
      type: "food",
      restaurant_name: pattern.preferredRestaurantName,
      cuisine: pattern.preferredCuisine,
      recent_count: pattern.matchCount,
      confidence,
      day_name: dayName,
      meal_type: mealType,
      is_delayed: deliveryMeta.isDelayed,
      delay_minutes: deliveryMeta.delayMinutes,
    },
    templateReason
  );

  const payload = {
    restaurantId: pattern.preferredRestaurantId,
    restaurantName: pattern.preferredRestaurantName,
    cuisine: pattern.preferredCuisine,
    items: pattern.preferredItems,
    platforms,
    recommendedPlatform: platforms[0]?.platform ?? "swiggy",
    alternatives,
    deliveryDelayMin: deliveryMeta.delayMinutes,
    isDelayed: deliveryMeta.isDelayed,
    avgOrderValue: pattern.avgOrderValue,
  };

  const suggestion = {
    id: uuidv4(),
    type: "food" as const,
    created_at: now.timestamp,
    expires_at: now.timestamp + SUGGESTION_TTL_MS,
    payload: JSON.stringify(payload),
    status: "active",
    confidence,
    reason_code: reasonCode,
    reason_detail: reasonDetail,
  };

  insertSuggestion(suggestion);
  setCooldown("food", now.timestamp, "active");
  broadcast({ type: "food", action: "new", suggestion: { ...suggestion, payload } });

  logger.info(
    "foodTrigger",
    `Created suggestion: ${pattern.preferredRestaurantName}, confidence=${pattern.confidence.toFixed(2)}, delayed=${deliveryMeta.isDelayed}`
  );
}

// Get top 2 alternative restaurants for the same cuisine/meal context
function getAlternativeRestaurants(
  primaryId: string,
  dayOfWeek: number
): string[] {
  // For Friday (biryani day), suggest other biryani places
  const primary = RESTAURANTS.find((r) => r.id === primaryId);
  if (!primary) return [];

  const alts = RESTAURANTS.filter(
    (r) => r.id !== primaryId && r.cuisine === primary.cuisine
  ).slice(0, 2);

  if (alts.length < 2) {
    // Fill with different cuisine alternatives
    const more = RESTAURANTS.filter(
      (r) => r.id !== primaryId && !alts.some((a) => a.id === r.id)
    ).slice(0, 2 - alts.length);
    alts.push(...more);
  }

  return alts.map((r) => r.id);
}
