import { v4 as uuidv4 } from "uuid";
import { analyzeFoodPattern } from "../analysis/foodPatternAnalyzer";
import { getFoodPlatformOptionsWithLive, getFoodDeliveryMetaWithLive } from "../live/foodPricing";
import { getFoodPlatformOptions } from "../live/pricingMock";
import { isCoolingDown, setCooldown } from "./cooldownManager";
import { getActiveSuggestion, insertSuggestion, hasConfirmedSuggestionToday } from "../db/queries/suggestions";
import { getAvgDeliveryMinForRestaurant, getFoodEvents, getAlternativeRestaurantsFromHistory } from "../db/queries/food";
import { broadcast } from "./suggestionQueue";
import { logger } from "../utils/logger";
import type { CurrentTime } from "../utils/timeUtils";
import { minutesOfDay } from "../utils/timeUtils";
import { analyzePattern, generateReasoning } from "../ai/mlServiceClient";
import { UI_TEXT_BLOCKLIST } from "../scraper/swiggyOrderMapper";

const CONFIDENCE_THRESHOLD = 0.65;
const LOOKAHEAD_MIN = 20;   
const LOOKBEHIND_MIN = 5;   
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
    const matchCount = mlResult?.match_count ?? 0;
    logger.info(
      "foodTrigger",
      `No food pattern found: confidence=${confidence.toFixed(2)} (threshold=${CONFIDENCE_THRESHOLD}), ` +
      `matches=${matchCount}. ${matchCount === 0
        ? "No historical food orders found for this day/time window in the last 60 days."
        : `Found ${matchCount} past order(s) but confidence is too low to suggest — the pattern is not strong enough yet.`}`
    );
    return;
  }

  // 4b. Guard: reject corrupted restaurant data
  if (
    UI_TEXT_BLOCKLIST.has(pattern.preferredRestaurantName.toLowerCase().trim()) ||
    pattern.preferredRestaurantName.length <= 2
  ) {
    logger.warn(
      "foodTrigger",
      `Skipping food suggestion: preferred restaurant "${pattern.preferredRestaurantName}" ` +
      `appears to be corrupted scraper data (UI text), not a real restaurant. ` +
      `Re-import Swiggy orders via POST /api/swiggy/import-orders to fix.`
    );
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
  const deliveryMeta = getFoodDeliveryMetaWithLive(
    pattern.preferredRestaurantId,
    pattern.preferredRestaurantName,
    now.timestamp,
    histAvg
  );

  // If delivery is delayed, expand the window by 10 min (trigger earlier)
  if (deliveryMeta.isDelayed) {
    inWindow = minutesToPeak >= -LOOKBEHIND_MIN && minutesToPeak <= LOOKAHEAD_MIN + 10;
  }

  if (!inWindow) {
    const peakHour = Math.floor(peakMinutes / 60);
    const peakMin = peakMinutes % 60;
    const peakTimeStr = `${peakHour % 12 || 12}:${String(peakMin).padStart(2, "0")} ${peakHour >= 12 ? "PM" : "AM"}`;
    logger.info(
      "foodTrigger",
      `Pattern found but not in suggestion window: your usual order time is ~${peakTimeStr}. ` +
      `Current time is ${minutesToPeak > 0 ? `${minutesToPeak} min before` : `${Math.abs(minutesToPeak)} min after`} the peak. ` +
      `Window: ${LOOKAHEAD_MIN} min before to ${LOOKBEHIND_MIN} min after.`
    );
    return;
  }

  // 7. Build platform options for primary restaurant
  const platforms = await getFoodPlatformOptionsWithLive(
    pattern.preferredRestaurantId,
    pattern.preferredItems,
    now.timestamp,
    histAvg
  );

  // 8. Build alternatives from user's actual order history
  const altRestaurants = getAlternativeRestaurantsFromHistory(pattern.preferredRestaurantId, 2);

  const alternatives = altRestaurants.map((restaurant) => {
    let altItems: Array<{ name: string; price: number }> = [];
    try {
      altItems = JSON.parse(restaurant.items) as Array<{ name: string; price: number }>;
    } catch {
      altItems = [{ name: `${restaurant.restaurant_name} order`, price: Math.round(restaurant.total_amount) }];
    }

    const altHistAvg = getAvgDeliveryMinForRestaurant(restaurant.restaurant_id);
    const altPlatforms = getFoodPlatformOptions(
      restaurant.restaurant_id,
      altItems.slice(0, 2),
      now.timestamp,
      altHistAvg
    );
    const bestAlt = altPlatforms[0]; // fastest
    return {
      restaurantId: restaurant.restaurant_id,
      restaurantName: restaurant.restaurant_name,
      cuisine: restaurant.cuisine_type,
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
    dataSource: platforms[0]?.dataSource ?? "mock",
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
    `Created suggestion: ${pattern.preferredRestaurantName}, confidence=${confidence.toFixed(2)}, delayed=${deliveryMeta.isDelayed}`
  );
}

