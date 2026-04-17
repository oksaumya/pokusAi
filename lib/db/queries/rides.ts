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
  type: string; // 'ride' | 'food'
  day_of_week: number;
  hour: number;
  minute: number;
  origin_label: string;
  dest_label: string;
  ride_type: string; // ride: cab/auto/moto | food: platform (swiggy/zomato)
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

export function getAllSchedules(): RecurringScheduleRow[] {
  const db = getDb();
  return db
    .prepare(`SELECT * FROM recurring_schedules ORDER BY day_of_week, hour, minute`)
    .all() as unknown as RecurringScheduleRow[];
}

export function deleteSchedule(id: number): void {
  const db = getDb();
  db.prepare(`DELETE FROM recurring_schedules WHERE id = ?`).run(id);
}

export function toggleSchedule(id: number, enabled: boolean): void {
  const db = getDb();
  db.prepare(`UPDATE recurring_schedules SET enabled = ? WHERE id = ?`).run(enabled ? 1 : 0, id);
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
      (label, type, day_of_week, hour, minute, origin_label, dest_label, ride_type, enabled)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(
    row.label, row.type ?? "ride", row.day_of_week, row.hour, row.minute,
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

/** Insert a scraped ride, skipping if the uber_trip_id already exists. */
export function insertScrapedRide(
  row: Omit<RideHistoryRow, "id"> & { uber_trip_id: string; data_source: string }
): boolean {
  const db = getDb();
  try {
    db.prepare(
      `INSERT OR IGNORE INTO ride_history
        (timestamp, day_of_week, hour, minute, origin_label, origin_lat, origin_lng,
         dest_label, dest_lat, dest_lng, platform, ride_type, fare, duration_min,
         surge_multiplier, uber_trip_id, data_source)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(
      row.timestamp, row.day_of_week, row.hour, row.minute,
      row.origin_label, row.origin_lat, row.origin_lng,
      row.dest_label, row.dest_lat, row.dest_lng,
      row.platform, row.ride_type, row.fare, row.duration_min,
      row.surge_multiplier, row.uber_trip_id, row.data_source
    );
    return true;
  } catch {
    return false; // Duplicate uber_trip_id
  }
}

/** Get count of scraped vs seeded rides. */
export function getRideCountsBySource(): Record<string, number> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT COALESCE(data_source, 'seed') as source, COUNT(*) as cnt
       FROM ride_history GROUP BY source`
    )
    .all() as unknown as Array<{ source: string; cnt: number }>;

  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.source] = r.cnt;
  return counts;
}

/** Insert a scrape session record. */
export function insertScrapeSession(type: string, startedAt: number): number {
  const db = getDb();
  db.prepare(
    `INSERT INTO scrape_sessions (type, started_at, status) VALUES (?, ?, 'running')`
  ).run(type, startedAt);

  const row = db.prepare(`SELECT last_insert_rowid() as id`).get() as unknown as { id: number };
  return row.id;
}

/** Update a scrape session with results. */
export function completeScrapeSession(
  id: number,
  tripsImported: number,
  error?: string
): void {
  const db = getDb();
  db.prepare(
    `UPDATE scrape_sessions SET completed_at = ?, trips_imported = ?, status = ?, error = ?
     WHERE id = ?`
  ).run(Date.now(), tripsImported, error ? "failed" : "completed", error ?? null, id);
}

/** Summary of scraped (real) ride data for the sidebar. */
export function getScrapedRideSummary(): {
  total: number;
  avgFare: number;
  topDest: string | null;
  oldestMs: number | null;
  newestMs: number | null;
} | null {
  const db = getDb();
  const stats = db
    .prepare(
      `SELECT COUNT(*) as total, AVG(fare) as avg_fare,
              MIN(timestamp) as oldest_ms, MAX(timestamp) as newest_ms
       FROM ride_history WHERE data_source = 'scraped'`
    )
    .get() as { total: number; avg_fare: number; oldest_ms: number; newest_ms: number } | undefined;

  if (!stats || stats.total === 0) return null;

  const topRow = db
    .prepare(
      `SELECT dest_label FROM ride_history WHERE data_source = 'scraped'
       GROUP BY dest_label ORDER BY COUNT(*) DESC LIMIT 1`
    )
    .get() as { dest_label: string } | undefined;

  return {
    total: stats.total,
    avgFare: Math.round(stats.avg_fare ?? 0),
    topDest: topRow?.dest_label ?? null,
    oldestMs: stats.oldest_ms,
    newestMs: stats.newest_ms,
  };
}

/** Get the last scrape session. */
export function getLastScrapeSession(): {
  started_at: number;
  trips_imported: number;
  status: string;
} | null {
  const db = getDb();
  const row = db
    .prepare(`SELECT started_at, trips_imported, status FROM scrape_sessions ORDER BY id DESC LIMIT 1`)
    .get() as unknown as { started_at: number; trips_imported: number; status: string } | undefined;
  return row ?? null;
}
