import { LOCATIONS } from "../seed/patterns";
import { logger } from "../utils/logger";
import type { ScrapedTrip } from "./uberTripScraper";
import type { RideHistoryRow } from "../db/queries/rides";

const KNOWN_LOCATIONS = Object.values(LOCATIONS);

/**
 * Fuzzy-match an address string to a known location label.
 * Tries area names, labels, and common aliases.
 */
function matchToKnownLocation(
  address: string
): { label: string; lat: number; lng: number } | null {
  if (!address) return null;
  const lower = address.toLowerCase();

  // Check each known location's area and label
  for (const loc of KNOWN_LOCATIONS) {
    if (
      lower.includes(loc.area.toLowerCase()) ||
      lower.includes(loc.label.toLowerCase())
    ) {
      return { label: loc.label, lat: loc.lat, lng: loc.lng };
    }
  }

  // Common aliases
  const aliases: Record<string, keyof typeof LOCATIONS> = {
    koramangala: "home",
    indiranagar: "office",
    hsr: "gym",
    "hsr layout": "gym",
    whitefield: "mall",
    phoenix: "mall",
    marketcity: "mall",
    airport: "airport",
    kempegowda: "airport",
    devanahalli: "airport",
    kia: "airport",
  };

  for (const [alias, key] of Object.entries(aliases)) {
    if (lower.includes(alias)) {
      const loc = LOCATIONS[key];
      return { label: loc.label, lat: loc.lat, lng: loc.lng };
    }
  }

  return null;
}

/**
 * Maps a scraped Uber trip to the ride_history row format.
 * Returns null if essential fields can't be determined.
 */
export function mapScrapedTripToRow(
  trip: ScrapedTrip
): (Omit<RideHistoryRow, "id"> & { uber_trip_id: string; data_source: string }) | null {
  const date = new Date(trip.timestamp);
  const dayOfWeek = date.getDay(); // 0 = Sunday
  const hour = date.getHours();
  const minute = date.getMinutes();

  const pickup = matchToKnownLocation(trip.pickupAddress);
  const dropoff = matchToKnownLocation(trip.dropoffAddress);

  // Use raw address as label if no known location match
  const originLabel = pickup?.label ?? (trip.pickupAddress.substring(0, 50) || "Unknown");
  const destLabel = dropoff?.label ?? (trip.dropoffAddress.substring(0, 50) || "Unknown");

  // Default coordinates to Bangalore center if unknown
  const originLat = pickup?.lat ?? 12.9716;
  const originLng = pickup?.lng ?? 77.5946;
  const destLat = dropoff?.lat ?? 12.9716;
  const destLng = dropoff?.lng ?? 77.5946;

  if (trip.fare === 0 && trip.durationMin === 0) {
    logger.warn("uberTripMapper", `Skipping trip ${trip.uberTripId}: no fare or duration`);
    return null;
  }

  return {
    timestamp: trip.timestamp,
    day_of_week: dayOfWeek,
    hour,
    minute,
    origin_label: originLabel,
    origin_lat: originLat,
    origin_lng: originLng,
    dest_label: destLabel,
    dest_lat: destLat,
    dest_lng: destLng,
    platform: "uber",
    ride_type: trip.rideType,
    fare: trip.fare,
    duration_min: trip.durationMin,
    surge_multiplier: trip.surgeMultiplier,
    uber_trip_id: trip.uberTripId,
    data_source: "scraped",
  };
}

/**
 * Maps an array of scraped trips, filtering out unmappable ones.
 */
export function mapScrapedTrips(
  trips: ScrapedTrip[]
): Array<Omit<RideHistoryRow, "id"> & { uber_trip_id: string; data_source: string }> {
  const mapped = trips
    .map(mapScrapedTripToRow)
    .filter((r): r is NonNullable<typeof r> => r !== null);

  logger.info("uberTripMapper", `Mapped ${mapped.length}/${trips.length} trips`);
  return mapped;
}
