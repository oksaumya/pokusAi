import { getDb } from "../client";

export interface RideHistoryRow {
  id: number;
  timestamp: number;
  day_of_week: number;
  hour: number;
  minute: number;
  origin_label: string;
  origin_lat: number;
  origin_lng: number;
  dest_label: string;
  dest_lat: number;
  dest_lng: number;
  platform: string;
  ride_type: string;
  fare: number;
  duration_min: number;
  surge_multiplier: number;
}

export interface RecurringScheduleRow {
  id: number;
  label: string;
  day_of_week: number;
  hour: number;
  minute: number;
  origin_label: string;
  dest_label: string;
  ride_type: string;
  enabled: number;
}

export function getRideHistoryForDayHour(
  dayOfWeek: number,
  sinceTimestamp: number
): RideHistoryRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM ride_history WHERE day_of_week = ? AND timestamp >= ? ORDER BY timestamp DESC`
    )
    .all(dayOfWeek, sinceTimestamp) as unknown as RideHistoryRow[];
}

export function getRecentRideHistory(limit = 100): RideHistoryRow[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM ride_history ORDER BY timestamp DESC LIMIT ?`)
    .all(limit) as unknown as RideHistoryRow[];
}

export function getRideCountForToday(
  todayStart: number,
  windowStartMin: number,
  windowEndMin: number
): number {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM ride_history WHERE timestamp >= ? AND (hour * 60 + minute) BETWEEN ? AND ?`
    )
    .get(todayStart, windowStartMin, windowEndMin) as unknown as { cnt: number };
  return row.cnt;
}

export function getSchedulesForDay(dayOfWeek: number): RecurringScheduleRow[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT * FROM recurring_schedules WHERE day_of_week = ? AND enabled = 1`
    )
    .all(dayOfWeek) as unknown as RecurringScheduleRow[];
}

export function insertRideHistory(row: Omit<RideHistoryRow, "id">): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO ride_history
      (timestamp, day_of_week, hour, minute, origin_label, origin_lat, origin_lng,
       dest_label, dest_lat, dest_lng, platform, ride_type, fare, duration_min, surge_multiplier)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    row.timestamp, row.day_of_week, row.hour, row.minute,
    row.origin_label, row.origin_lat, row.origin_lng,
    row.dest_label, row.dest_lat, row.dest_lng,
    row.platform, row.ride_type, row.fare, row.duration_min, row.surge_multiplier
  );
}

export function insertRecurringSchedule(
  row: Omit<RecurringScheduleRow, "id">
): void {
  const db = getDb();
  db.prepare(
    `INSERT OR IGNORE INTO recurring_schedules
      (label, day_of_week, hour, minute, origin_label, dest_label, ride_type, enabled)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(
    row.label, row.day_of_week, row.hour, row.minute,
    row.origin_label, row.dest_label, row.ride_type, row.enabled
  );
}

/** Returns all ride history as minimal events for the Python ML service. */
export function getRideEvents(): Array<{ timestamp: number; day_of_week: number; hour: number; minute: number }> {
  const db = getDb();
  return db
    .prepare(`SELECT timestamp, day_of_week, hour, minute FROM ride_history ORDER BY timestamp DESC`)
    .all() as unknown as Array<{ timestamp: number; day_of_week: number; hour: number; minute: number }>;
}

export function getRideHistoryCount(): number {
  const db = getDb();
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM ride_history`).get() as unknown as { cnt: number };
  return row.cnt;
}
