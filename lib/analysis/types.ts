export interface PatternResult {
  confidence: number;
  preferredOrigin: string;
  preferredDest: string;
  preferredPlatform: string;
  preferredRideType: string;
  peakMinuteOfDay: number; // most common time in minutes from midnight
  matchCount: number; // number of events contributing
}

export interface FoodPatternResult {
  confidence: number;
  preferredRestaurantId: string;
  preferredRestaurantName: string;
  preferredItems: Array<{ name: string; price: number }>;
  preferredPlatform: string;
  preferredCuisine: string;
  peakMinuteOfDay: number;
  matchCount: number;
  avgOrderValue: number;
  recentWindowLabel: string; // e.g., "8 of the last 9 Friday evenings"
}

export interface TimeSlot {
  dayOfWeek: number;
  hour: number;
  minute: number;
}
