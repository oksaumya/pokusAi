import seedrandom from "seedrandom";
import { getDistance } from "../seed/patterns";
import { RESTAURANTS } from "../seed/patterns";

// Use 5-minute buckets so prices are stable within each window
function getTimeBucket(timestamp: number): number {
  return Math.floor(timestamp / 300_000);
}

function seededRand(seed: string): number {
  return seedrandom(seed)();
}

export interface PlatformRideOption {
  platform: string;
  displayName: string;
  rideType: string;
  price: number;
  eta: number; // minutes
  surgeMultiplier: number;
  dataSource: "mock" | "live" | "cached";
}

export interface PlatformFoodOption {
  platform: string;
  displayName: string;
  restaurantName: string;
  items: Array<{ name: string; price: number }>;
  totalPrice: number;
  deliveryEta: number; // minutes
  deliveryFee: number;
  dataSource: "mock" | "live" | "cached";
}

const RIDE_BASE: Record<
  string,
  { base: number; perKm: number; name: string; types: string[] }
> = {
  uber: {
    base: 50,
    perKm: 12,
    name: "Uber",
    types: ["cab"],
  },
  ola: {
    base: 45,
    perKm: 10,
    name: "Ola",
    types: ["cab", "auto"],
  },
  rapido: {
    base: 35,
    perKm: 8,
    name: "Rapido",
    types: ["auto", "bike"],
  },
};

export function getRidePlatformOptions(
  origin: string,
  dest: string,
  hour: number,
  timestamp: number
): PlatformRideOption[] {
  const distance = getDistance(origin, dest);
  const bucket = getTimeBucket(timestamp);

  const isPeak = (hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20);

  const options: PlatformRideOption[] = [];

  for (const [platformId, cfg] of Object.entries(RIDE_BASE)) {
    // Surge: seeded per platform + bucket
    const surgeBase = seededRand(`surge-${platformId}-${bucket}`);
    const surge = isPeak
      ? 1.0 + surgeBase * 0.8 // 1.0-1.8x during peak
      : 1.0 + surgeBase * 0.1; // 1.0-1.1x off-peak

    const priceNoise = 0.9 + seededRand(`price-${platformId}-${bucket}`) * 0.2;
    const price = Math.round((cfg.base + distance * cfg.perKm) * surge * priceNoise);

    // ETA: base 3-8 min driver dispatch + traffic variance
    const etaBase = 3 + seededRand(`eta-${platformId}-${bucket}`) * 5;
    const trafficVariance = isPeak ? seededRand(`traffic-${platformId}-${bucket}`) * 4 : 0;
    const eta = Math.round(etaBase + trafficVariance);

    // All platforms offer their first type as default
    const rideType = cfg.types[0];

    options.push({
      platform: platformId,
      displayName: cfg.name,
      rideType,
      price,
      eta,
      surgeMultiplier: Math.round(surge * 10) / 10,
      dataSource: "mock" as const,
    });
  }

  // Sort by price ascending
  return options.sort((a, b) => a.price - b.price);
}

export interface FoodDeliveryMeta {
  deliveryEta: number;
  baseDeliveryTime: number;
  delayMinutes: number;
  isDelayed: boolean;
}

export function getFoodDeliveryMeta(
  restaurantId: string,
  timestamp: number,
  historicalAvgMin: number
): FoodDeliveryMeta {
  const bucket = getTimeBucket(timestamp);
  const restaurant = RESTAURANTS.find((r) => r.id === restaurantId);
  const avgDelivery = restaurant?.avgDelivery ?? historicalAvgMin;

  // Simulate current ETA with some variance
  const variance = seededRand(`delivery-${restaurantId}-${bucket}`) * 15 - 5; // -5 to +10
  const deliveryEta = Math.max(10, Math.round(avgDelivery + variance));
  const delayMinutes = Math.max(0, deliveryEta - historicalAvgMin);

  return {
    deliveryEta,
    baseDeliveryTime: historicalAvgMin,
    delayMinutes,
    isDelayed: delayMinutes >= 12,
  };
}

export function getFoodPlatformOptions(
  restaurantId: string,
  items: Array<{ name: string; price: number }>,
  timestamp: number,
  historicalAvgMin: number
): PlatformFoodOption[] {
  const bucket = getTimeBucket(timestamp);

  const swiggyMeta = getFoodDeliveryMeta(restaurantId, timestamp, historicalAvgMin);
  const zomatoMeta = getFoodDeliveryMeta(
    restaurantId + "-zomato",
    timestamp,
    historicalAvgMin + 5
  );

  const itemTotal = items.reduce((s, i) => s + i.price, 0);

  const swiggyFee = itemTotal > 299 ? 0 : 29;
  const zomatoFee = itemTotal > 199 ? 25 : 49;

  // Zomato slightly cheaper in base price sometimes
  const zomatoDiscount = seededRand(`zomato-discount-${bucket}`) > 0.5 ? 0.95 : 1.0;

  return [
    {
      platform: "swiggy",
      displayName: "Swiggy",
      restaurantName: restaurantId,
      items,
      totalPrice: itemTotal + swiggyFee,
      deliveryEta: swiggyMeta.deliveryEta,
      deliveryFee: swiggyFee,
      dataSource: "mock" as const,
    },
    {
      platform: "zomato",
      displayName: "Zomato",
      restaurantName: restaurantId,
      items,
      totalPrice: Math.round((itemTotal + zomatoFee) * zomatoDiscount),
      deliveryEta: zomatoMeta.deliveryEta,
      deliveryFee: zomatoFee,
      dataSource: "mock" as const,
    },
  ].sort((a, b) => a.deliveryEta - b.deliveryEta); // sort by speed
}
