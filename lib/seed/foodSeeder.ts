import seedrandom from "seedrandom";
import { insertFoodHistory, getFoodHistoryCount } from "../db/queries/food";
import { RESTAURANTS, FOOD_SLOTS, type FoodSlot } from "./patterns";
import { logger } from "../utils/logger";

const rng = seedrandom("pokusai-food-v1");

function rand(): number {
  return rng();
}

function weightedChoice(weights: Record<string, number>): string {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r <= 0) return key;
  }
  return entries[entries.length - 1][0];
}

function gaussian(mean: number, std: number): number {
  const u1 = rand();
  const u2 = rand();
  const z = Math.sqrt(-2 * Math.log(u1 + 0.0001)) * Math.cos(2 * Math.PI * u2);
  return mean + std * z;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getApplicableSlots(dayOfWeek: number): FoodSlot[] {
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isMonday = dayOfWeek === 1;
  const isFriday = dayOfWeek === 5;
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  return FOOD_SLOTS.filter((slot) => {
    switch (slot.dayTypes) {
      case "weekday":
        // Weekday slots apply Mon-Thu (not Friday, which has its own dinner)
        if (slot.mealType === "dinner") {
          return isWeekday && !isFriday && !isMonday; // Tue-Thu dinner
        }
        return isWeekday && !isFriday; // weekday lunch (Mon-Thu)
      case "monday":
        return isMonday;
      case "friday":
        return isFriday;
      case "weekend":
        return isWeekend && slot.mealType === "dinner";
      case "weekend_morning":
        return isWeekend;
      default:
        return false;
    }
  });
}

export function seedFoodHistory(): void {
  if (getFoodHistoryCount() > 0) {
    logger.info("foodSeeder", "Food history already seeded, skipping");
    return;
  }

  logger.info("foodSeeder", "Seeding 60 days of food order history...");

  const now = Date.now();
  const DAYS = 60;
  let inserted = 0;

  for (let daysAgo = DAYS; daysAgo >= 1; daysAgo--) {
    const dayStart = now - daysAgo * 86_400_000;
    const date = new Date(dayStart);
    const dayOfWeek = date.getDay();
    const isRecent = daysAgo <= 14;

    const slots = getApplicableSlots(dayOfWeek);

    for (const slot of slots) {
      const effectiveFreq =
        isRecent && slot.amplifyRecent
          ? Math.min(slot.frequency * 1.15, 0.95)
          : slot.frequency;

      if (rand() > effectiveFreq) continue;

      // Time with jitter
      let hour = slot.baseHour;
      let minute = slot.baseMinute;
      const jitterMinutes = clamp(
        Math.round(gaussian(0, slot.jitterMin / 2)),
        -slot.jitterMin,
        slot.jitterMin
      );
      minute += jitterMinutes;
      if (minute < 0) { hour -= 1; minute += 60; }
      if (minute >= 60) { hour += 1; minute -= 60; }
      hour = clamp(hour, 0, 23);
      minute = clamp(minute, 0, 59);

      const timestamp = dayStart + hour * 3_600_000 + minute * 60_000;

      const restaurantId = weightedChoice(slot.restaurantWeights);
      const restaurant = RESTAURANTS.find((r) => r.id === restaurantId)!;

      // Pick 1-2 items from restaurant menu
      const numItems = rand() < 0.6 ? 2 : 1;
      const shuffled = [...restaurant.items].sort(() => rand() - 0.5);
      const selectedItems = shuffled.slice(0, numItems);

      // For biryani orders, always include raita if available
      if (
        restaurant.cuisine === "Biryani" &&
        !selectedItems.find((i) => i.name.includes("Raita"))
      ) {
        const raita = restaurant.items.find((i) => i.name.includes("Raita"));
        if (raita) selectedItems.push(raita);
      }

      const total = selectedItems.reduce((s, i) => s + i.price, 0);
      const deliveryMin = Math.round(
        restaurant.avgDelivery + gaussian(0, 5)
      );

      const platform = weightedChoice(slot.platformWeights);

      insertFoodHistory({
        timestamp,
        day_of_week: dayOfWeek,
        hour,
        minute,
        platform,
        restaurant_id: restaurantId,
        restaurant_name: restaurant.name,
        cuisine_type: restaurant.cuisine,
        items: JSON.stringify(selectedItems),
        total_amount: total,
        delivery_min: clamp(deliveryMin, 10, 75),
      });
      inserted++;
    }
  }

  logger.info("foodSeeder", `Inserted ${inserted} food history rows`);
}
