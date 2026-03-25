import { logger } from "../utils/logger";
import { LOCATIONS, getBaseDuration, getDistance } from "../seed/patterns";
import seedrandom from "seedrandom";

export interface TrafficData {
  durationMin: number;
  baselineDurationMin: number;
  delayMinutes: number;
  distanceKm: number;
  recommendedLeadMinutes: number;
  dataSource: "live" | "mock" | "cached" | "static";
}

// 5-minute cache
const _cache: Map<string, { data: TrafficData; expiresAt: number }> = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCacheKey(origin: string, dest: string): string {
  return `${origin}|${dest}`;
}

async function fetchFromOpenRouteService(
  origin: string,
  dest: string
): Promise<TrafficData | null> {
  const apiKey = process.env.OPENROUTESERVICE_API_KEY;
  if (!apiKey || apiKey === "your_key_here") return null;

  const originLoc = Object.values(LOCATIONS).find((l) => l.label === origin);
  const destLoc = Object.values(LOCATIONS).find((l) => l.label === dest);
  if (!originLoc || !destLoc) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(
      "https://api.openrouteservice.org/v2/matrix/driving-car",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: apiKey,
        },
        body: JSON.stringify({
          locations: [
            [originLoc.lng, originLoc.lat],
            [destLoc.lng, destLoc.lat],
          ],
          metrics: ["duration", "distance"],
        }),
        signal: controller.signal,
      }
    );

    clearTimeout(timeout);

    if (!response.ok) {
      logger.warn("trafficClient", `ORS API error: ${response.status}`);
      return null;
    }

    const data = await response.json();
    const durationSec = data?.durations?.[0]?.[1];
    const distanceM = data?.distances?.[0]?.[1];

    if (!durationSec) return null;

    const durationMin = Math.round(durationSec / 60);
    const baseline = getBaseDuration(origin, dest);
    const delayMinutes = Math.max(0, durationMin - baseline);
    const distanceKm = distanceM ? distanceM / 1000 : getDistance(origin, dest);

    return {
      durationMin,
      baselineDurationMin: baseline,
      delayMinutes,
      distanceKm,
      recommendedLeadMinutes: Math.ceil(delayMinutes / 5) * 5,
      dataSource: "live",
    };
  } catch (err) {
    logger.warn("trafficClient", "ORS fetch failed", err);
    return null;
  }
}

function getMockTrafficData(origin: string, dest: string, timestamp: number): TrafficData {
  // Use 5-min bucket for stable mock values
  const bucket = Math.floor(timestamp / 300_000);
  const rng = seedrandom(`traffic-${origin}-${dest}-${bucket}`);

  const baseline = getBaseDuration(origin, dest);
  const distance = getDistance(origin, dest);

  // Simulate variable traffic
  const hour = new Date(timestamp).getHours();
  const isPeak = (hour >= 8 && hour <= 10) || (hour >= 17 && hour <= 20);

  let delay = 0;
  if (isPeak) {
    delay = Math.round(rng() * 25); // 0-25 min delay during peak
  } else {
    delay = Math.round(rng() * 8); // 0-8 min delay off-peak
  }

  const durationMin = baseline + delay;

  return {
    durationMin,
    baselineDurationMin: baseline,
    delayMinutes: delay,
    distanceKm: distance,
    recommendedLeadMinutes: Math.ceil(delay / 5) * 5,
    dataSource: "mock",
  };
}

export async function getTrafficData(
  origin: string,
  dest: string,
  timestamp: number = Date.now()
): Promise<TrafficData> {
  const cacheKey = getCacheKey(origin, dest);
  const cached = _cache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    logger.debug("trafficClient", `Cache hit for ${origin} → ${dest}`);
    return { ...cached.data, dataSource: "cached" };
  }

  // Try live API
  const live = await fetchFromOpenRouteService(origin, dest);
  if (live) {
    _cache.set(cacheKey, { data: live, expiresAt: Date.now() + CACHE_TTL_MS });
    logger.info("trafficClient", `Live traffic: ${origin} → ${dest} = ${live.durationMin}min (+${live.delayMinutes}min delay)`);
    return live;
  }

  // Fallback to mock
  const mock = getMockTrafficData(origin, dest, timestamp);
  _cache.set(cacheKey, {
    data: mock,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
  logger.debug("trafficClient", `Mock traffic: ${origin} → ${dest} = ${mock.durationMin}min (+${mock.delayMinutes}min delay)`);
  return mock;
}
