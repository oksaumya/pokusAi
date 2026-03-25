import { getDb } from "../client";

export interface FoodHistoryRow {
  id: number;
  timestamp: number;
  day_of_week: number;
  hour: number;
  minute: number;
  platform: string;
  restaurant_id: string;
  restaurant_name: string;
  cuisine_type: string;
  items: string; // JSON string
  total_amount: number;
  delivery_min: number;
}

export function getFoodHistoryForDay(
  dayOfWeek: number,
  sinceTimestamp: number
): FoodHistoryRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM food_history WHERE day_of_week = ? AND timestamp >= ? ORDER BY timestamp DESC`
    )
    .all(dayOfWeek, sinceTimestamp) as unknown as FoodHistoryRow[];
}

export function getRecentFoodHistory(limit = 100): FoodHistoryRow[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM food_history ORDER BY timestamp DESC LIMIT ?`)
    .all(limit) as unknown as FoodHistoryRow[];
}

export function getFoodCountForToday(
  todayStart: number,
  windowStartMin: number,
  windowEndMin: number
): number {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM food_history WHERE timestamp >= ? AND (hour * 60 + minute) BETWEEN ? AND ?`
    )
    .get(todayStart, windowStartMin, windowEndMin) as unknown as { cnt: number };
  return row.cnt;
}

export function getAvgDeliveryMinForRestaurant(restaurantId: string): number {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT AVG(delivery_min) as avg FROM food_history WHERE restaurant_id = ?`
    )
    .get(restaurantId) as { avg: number | null };
  return row.avg ?? 30;
}

export function insertFoodHistory(row: Omit<FoodHistoryRow, "id">): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO food_history
      (timestamp, day_of_week, hour, minute, platform, restaurant_id, restaurant_name,
       cuisine_type, items, total_amount, delivery_min)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    row.timestamp, row.day_of_week, row.hour, row.minute,
    row.platform, row.restaurant_id, row.restaurant_name,
    row.cuisine_type, row.items, row.total_amount, row.delivery_min
  );
}

/** Returns all food history as minimal events for the Python ML service. */
export function getFoodEvents(): Array<{ timestamp: number; day_of_week: number; hour: number; minute: number }> {
  const db = getDb();
  return db
    .prepare(`SELECT timestamp, day_of_week, hour, minute FROM food_history ORDER BY timestamp DESC`)
    .all() as unknown as Array<{ timestamp: number; day_of_week: number; hour: number; minute: number }>;
}

export function getFoodHistoryCount(): number {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM food_history`).get() as unknown as { cnt: number };
  return row.cnt;
}
