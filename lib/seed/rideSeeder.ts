import seedrandom from "seedrandom";
import { insertRideHistory, insertRecurringSchedule, getRideHistoryCount } from "../db/queries/rides";
import {
  LOCATIONS,
  RIDE_SLOTS,
  RIDE_TYPES,
  type RidePlatform,
  getBaseDuration,
  getDistance,
} from "./patterns";
import { logger } from "../utils/logger";

const rng = seedrandom("pokusai-rides-v1");

function rand(): number {
  return rng();
}

function weightedChoice<T>(weights: Record<string, number>): T {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [key, w] of entries) {
    r -= w;
    if (r <= 0) return key as T;
  }
  return entries[entries.length - 1][0] as T;
}

function gaussian(mean: number, std: number): number {
  // Box-Muller transform
  const u1 = rand();
  const u2 = rand();
  const z = Math.sqrt(-2 * Math.log(u1 + 0.0001)) * Math.cos(2 * Math.PI * u2);
  return mean + std * z;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function seedRideHistory(): void {
  if (getRideHistoryCount() > 0) {
    logger.info("rideSeeder", "Ride history already seeded, skipping");
    return;
  }

  logger.info("rideSeeder", "Seeding 60 days of ride history...");

  const now = Date.now();
  const DAYS = 60;
  let inserted = 0;

  for (let daysAgo = DAYS; daysAgo >= 1; daysAgo--) {
    const dayStart = now - daysAgo * 86_400_000;
    const date = new Date(dayStart);
    const dayOfWeek = date.getDay();
    const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    const isSaturday = dayOfWeek === 6;
    const isRecent = daysAgo <= 14;

    for (const slot of RIDE_SLOTS) {
      // Check day type match
      const matches =
        (slot.dayTypes === "weekday" && isWeekday) ||
        (slot.dayTypes === "weekend" && isWeekend) ||
        (slot.dayTypes === "saturday" && isSaturday);

      if (!matches) continue;

      // Frequency check (recent days get a boost)
      const effectiveFreq = isRecent && slot.amplifyRecent
        ? Math.min(slot.frequency * 1.15, 0.95)
        : slot.frequency;

      if (rand() > effectiveFreq) continue;

      // 10% noise: random jitter outside normal window
      const isNoise = rand() < 0.08;

      let hour = slot.baseHour;
      let minute = slot.baseMinute;

      if (isNoise) {
        hour = Math.floor(rand() * 14) + 7; // 7 AM - 9 PM
        minute = Math.floor(rand() * 60);
      } else {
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
      }

      const timestamp = dayStart + hour * 3_600_000 + minute * 60_000;

      const platform = weightedChoice<RidePlatform>(slot.platformWeights);
      const availableTypes = RIDE_TYPES[platform];
      const rideType = weightedChoice<string>(
        Object.fromEntries(
          Object.entries(slot.rideTypeWeights).filter(([t]) =>
            availableTypes.includes(t)
          )
        )
      ) || availableTypes[0];

      const origin = LOCATIONS[slot.origin];
      const dest = LOCATIONS[slot.dest];
      const distance = getDistance(origin.label, dest.label);
      const baseDuration = getBaseDuration(origin.label, dest.label);

      // Surge: peak hours
      const isPeak = (hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20);
      const surge = isPeak
        ? 1.0 + rand() * 0.8  // 1.0 - 1.8x
        : 1.0 + rand() * 0.1; // 1.0 - 1.1x

      const BASE_FARES: Record<RidePlatform, { base: number; perKm: number }> = {
        uber: { base: 50, perKm: 12 },
        ola: { base: 45, perKm: 10 },
        rapido: { base: 35, perKm: 8 },
      };
      const { base, perKm } = BASE_FARES[platform];
      const fare = Math.round((base + distance * perKm) * surge * (0.9 + rand() * 0.2));

      const trafficFactor = isPeak ? 1.0 + rand() * 0.5 : 1.0 + rand() * 0.15;
      const duration = Math.round(baseDuration * trafficFactor);

      insertRideHistory({
        timestamp,
        day_of_week: dayOfWeek,
        hour,
        minute,
        origin_label: origin.label,
        origin_lat: origin.lat,
        origin_lng: origin.lng,
        dest_label: dest.label,
        dest_lat: dest.lat,
        dest_lng: dest.lng,
        platform,
        ride_type: rideType,
        fare,
        duration_min: duration,
        surge_multiplier: surge,
      });
      inserted++;
    }
  }

  logger.info("rideSeeder", `Inserted ${inserted} ride history rows`);

  // Seed recurring schedules
  insertRecurringSchedule({
    label: "Office",
    day_of_week: 1, // placeholder - we'll insert for all weekdays
    hour: 9,
    minute: 0,
    origin_label: "Home",
    dest_label: "Office",
    ride_type: "cab",
    enabled: 1,
  });

  // Weekdays Mon-Fri (1-5)
  for (let dow = 2; dow <= 5; dow++) {
    insertRecurringSchedule({
      label: "Office",
      day_of_week: dow,
      hour: 9,
      minute: 0,
      origin_label: "Home",
      dest_label: "Office",
      ride_type: "cab",
      enabled: 1,
    });
  }

  // Saturday Gym
  insertRecurringSchedule({
    label: "Gym",
    day_of_week: 6,
    hour: 10,
    minute: 45,
    origin_label: "Home",
    dest_label: "Gym",
    ride_type: "auto",
    enabled: 1,
  });

  logger.info("rideSeeder", "Seeded recurring schedules");
}
