// Bangalore-based commuter persona
// All lat/lng are real Bangalore coordinates

export const LOCATIONS = {
  home: {
    label: "Home",
    lat: 12.9352,
    lng: 77.6245,
    area: "Koramangala",
  },
  office: {
    label: "Office",
    lat: 12.9784,
    lng: 77.6408,
    area: "Indiranagar",
  },
  gym: {
    label: "Gym",
    lat: 12.9254,
    lng: 77.6263,
    area: "HSR Layout",
  },
  mall: {
    label: "Phoenix Marketcity",
    lat: 12.9961,
    lng: 77.6964,
    area: "Whitefield",
  },
  airport: {
    label: "Kempegowda Airport",
    lat: 13.1986,
    lng: 77.7066,
    area: "Devanahalli",
  },
} as const;

export const RIDE_PLATFORMS = ["uber", "ola", "rapido"] as const;
export type RidePlatform = (typeof RIDE_PLATFORMS)[number];

export const RIDE_TYPES: Record<RidePlatform, string[]> = {
  uber: ["cab"],
  ola: ["cab", "auto"],
  rapido: ["auto", "bike"],
};

// Distance in km between key locations (approximate)
export const DISTANCES: Record<string, Record<string, number>> = {
  Home: { Office: 7.2, Gym: 3.1, "Phoenix Marketcity": 11.4, "Kempegowda Airport": 38.0 },
  Office: { Home: 7.2, Gym: 9.8, "Phoenix Marketcity": 15.2, "Kempegowda Airport": 42.0 },
  Gym: { Home: 3.1, Office: 9.8 },
};

export function getDistance(from: string, to: string): number {
  return DISTANCES[from]?.[to] ?? DISTANCES[to]?.[from] ?? 8.0;
}

// Baseline trip durations in minutes (normal traffic)
export const BASELINE_DURATIONS: Record<string, Record<string, number>> = {
  Home: { Office: 25, Gym: 12, "Phoenix Marketcity": 35, "Kempegowda Airport": 75 },
  Office: { Home: 25, Gym: 30, "Phoenix Marketcity": 40, "Kempegowda Airport": 80 },
  Gym: { Home: 12, Office: 30 },
};

export function getBaseDuration(from: string, to: string): number {
  return BASELINE_DURATIONS[from]?.[to] ?? BASELINE_DURATIONS[to]?.[from] ?? 30;
}

// Ride pattern config
export interface RideSlot {
  dayTypes: "weekday" | "weekend" | "saturday" | "sunday";
  baseHour: number;
  baseMinute: number;
  jitterMin: number; // ±jitter in minutes
  frequency: number; // 0..1 probability of occurrence
  origin: keyof typeof LOCATIONS;
  dest: keyof typeof LOCATIONS;
  platformWeights: Record<RidePlatform, number>;
  rideTypeWeights: Record<string, number>;
  amplifyRecent?: boolean; // boost frequency in last 14 days
}

export const RIDE_SLOTS: RideSlot[] = [
  {
    dayTypes: "weekday",
    baseHour: 9,
    baseMinute: 0,
    jitterMin: 10,
    frequency: 0.85,
    origin: "home",
    dest: "office",
    platformWeights: { uber: 0.6, ola: 0.4, rapido: 0.0 },
    rideTypeWeights: { cab: 1.0 },
    amplifyRecent: true,
  },
  {
    dayTypes: "weekday",
    baseHour: 18,
    baseMinute: 45,
    jitterMin: 15,
    frequency: 0.75,
    origin: "office",
    dest: "home",
    platformWeights: { uber: 0.7, ola: 0.1, rapido: 0.2 },
    rideTypeWeights: { cab: 0.6, auto: 0.4 },
    amplifyRecent: true,
  },
  {
    dayTypes: "saturday",
    baseHour: 10,
    baseMinute: 45,
    jitterMin: 10,
    frequency: 0.5,
    origin: "home",
    dest: "gym",
    platformWeights: { uber: 0.0, ola: 0.3, rapido: 0.7 },
    rideTypeWeights: { auto: 0.6, bike: 0.4 },
    amplifyRecent: true,
  },
  {
    dayTypes: "weekend",
    baseHour: 14,
    baseMinute: 30,
    jitterMin: 90,
    frequency: 0.35,
    origin: "home",
    dest: "mall",
    platformWeights: { uber: 0.8, ola: 0.2, rapido: 0.0 },
    rideTypeWeights: { cab: 1.0 },
    amplifyRecent: false,
  },
];

// Food config
export interface Restaurant {
  id: string;
  name: string;
  cuisine: string;
  avgDelivery: number; // minutes
  priceRange: [number, number]; // min, max order value
  items: Array<{ name: string; price: number }>;
}

export const RESTAURANTS: Restaurant[] = [
  {
    id: "paradise",
    name: "Paradise Biryani House",
    cuisine: "Biryani",
    avgDelivery: 30,
    priceRange: [280, 450],
    items: [
      { name: "Chicken Biryani", price: 249 },
      { name: "Mutton Biryani", price: 329 },
      { name: "Raita", price: 49 },
      { name: "Mirchi Ka Salan", price: 69 },
    ],
  },
  {
    id: "behrouz",
    name: "Behrouz Biryani",
    cuisine: "Biryani",
    avgDelivery: 35,
    priceRange: [350, 550],
    items: [
      { name: "Royal Chicken Biryani", price: 329 },
      { name: "Nawabi Mutton Biryani", price: 399 },
      { name: "Raita", price: 59 },
    ],
  },
  {
    id: "biryani_blues",
    name: "Biryani Blues",
    cuisine: "Biryani",
    avgDelivery: 28,
    priceRange: [260, 420],
    items: [
      { name: "Chicken Dum Biryani", price: 229 },
      { name: "Veg Biryani", price: 179 },
      { name: "Burhani Raita", price: 49 },
    ],
  },
  {
    id: "green_bowl",
    name: "Green Bowl",
    cuisine: "Healthy",
    avgDelivery: 22,
    priceRange: [180, 320],
    items: [
      { name: "Quinoa Salad", price: 199 },
      { name: "Chicken Caesar Wrap", price: 229 },
      { name: "Avocado Toast", price: 179 },
      { name: "Fruit Bowl", price: 149 },
    ],
  },
  {
    id: "mainland_china",
    name: "Mainland China",
    cuisine: "Chinese",
    avgDelivery: 40,
    priceRange: [400, 800],
    items: [
      { name: "Chicken Manchurian", price: 349 },
      { name: "Veg Fried Rice", price: 249 },
      { name: "Hakka Noodles", price: 299 },
    ],
  },
  {
    id: "burger_king",
    name: "Burger King",
    cuisine: "Fast Food",
    avgDelivery: 20,
    priceRange: [150, 350],
    items: [
      { name: "Whopper", price: 179 },
      { name: "Crispy Veg Burger", price: 129 },
      { name: "French Fries", price: 89 },
      { name: "Cheese Burst Fries", price: 119 },
    ],
  },
  {
    id: "id_fresh",
    name: "ID Fresh Food",
    cuisine: "South Indian",
    avgDelivery: 25,
    priceRange: [120, 280],
    items: [
      { name: "Masala Dosa", price: 99 },
      { name: "Idli Sambar (6 pcs)", price: 79 },
      { name: "Rava Upma", price: 89 },
    ],
  },
  {
    id: "barbeque_nation",
    name: "Barbeque Nation",
    cuisine: "Indian",
    avgDelivery: 45,
    priceRange: [600, 1200],
    items: [
      { name: "BBQ Chicken Platter", price: 549 },
      { name: "Paneer Tikka", price: 349 },
      { name: "Chicken Wings", price: 299 },
    ],
  },
];

export interface FoodSlot {
  dayTypes: "weekday" | "monday" | "friday" | "weekend" | "weekend_morning";
  mealType: "lunch" | "dinner" | "brunch";
  baseHour: number;
  baseMinute: number;
  jitterMin: number;
  frequency: number;
  restaurantWeights: Record<string, number>; // restaurant id -> weight
  platformWeights: { swiggy: number; zomato: number };
  amplifyRecent?: boolean;
}

export const FOOD_SLOTS: FoodSlot[] = [
  // Weekday lunch
  {
    dayTypes: "weekday",
    mealType: "lunch",
    baseHour: 12,
    baseMinute: 45,
    jitterMin: 15,
    frequency: 0.7,
    restaurantWeights: {
      id_fresh: 0.3,
      mainland_china: 0.25,
      burger_king: 0.25,
      green_bowl: 0.2,
    },
    platformWeights: { swiggy: 0.55, zomato: 0.45 },
    amplifyRecent: false,
  },
  // Monday dinner — lighter meals
  {
    dayTypes: "monday",
    mealType: "dinner",
    baseHour: 20,
    baseMinute: 15,
    jitterMin: 15,
    frequency: 0.65,
    restaurantWeights: {
      green_bowl: 0.6,
      id_fresh: 0.3,
      burger_king: 0.1,
    },
    platformWeights: { swiggy: 0.6, zomato: 0.4 },
    amplifyRecent: true,
  },
  // Tue-Thu dinner
  {
    dayTypes: "weekday",
    mealType: "dinner",
    baseHour: 20,
    baseMinute: 20,
    jitterMin: 20,
    frequency: 0.5,
    restaurantWeights: {
      mainland_china: 0.3,
      burger_king: 0.25,
      barbeque_nation: 0.2,
      id_fresh: 0.25,
    },
    platformWeights: { swiggy: 0.5, zomato: 0.5 },
    amplifyRecent: false,
  },
  // Friday dinner — BIRYANI!
  {
    dayTypes: "friday",
    mealType: "dinner",
    baseHour: 20,
    baseMinute: 30,
    jitterMin: 10,
    frequency: 0.85,
    restaurantWeights: {
      paradise: 0.65,
      behrouz: 0.2,
      biryani_blues: 0.15,
    },
    platformWeights: { swiggy: 0.55, zomato: 0.45 },
    amplifyRecent: true,
  },
  // Weekend brunch
  {
    dayTypes: "weekend_morning",
    mealType: "brunch",
    baseHour: 11,
    baseMinute: 0,
    jitterMin: 30,
    frequency: 0.65,
    restaurantWeights: {
      id_fresh: 0.4,
      green_bowl: 0.35,
      burger_king: 0.25,
    },
    platformWeights: { swiggy: 0.5, zomato: 0.5 },
    amplifyRecent: false,
  },
  // Weekend dinner
  {
    dayTypes: "weekend",
    mealType: "dinner",
    baseHour: 20,
    baseMinute: 30,
    jitterMin: 30,
    frequency: 0.8,
    restaurantWeights: {
      barbeque_nation: 0.3,
      mainland_china: 0.3,
      paradise: 0.25,
      behrouz: 0.15,
    },
    platformWeights: { swiggy: 0.45, zomato: 0.55 },
    amplifyRecent: false,
  },
];
