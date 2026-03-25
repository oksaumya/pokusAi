import { getDb } from "./client";

export function runMigrations(): void {
  const db = getDb();

  db.exec(`
    CREATE TABLE IF NOT EXISTS ride_history (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp       INTEGER NOT NULL,
      day_of_week     INTEGER NOT NULL,
      hour            INTEGER NOT NULL,
      minute          INTEGER NOT NULL,
      origin_label    TEXT NOT NULL,
      origin_lat      REAL NOT NULL DEFAULT 12.9716,
      origin_lng      REAL NOT NULL DEFAULT 77.5946,
      dest_label      TEXT NOT NULL,
      dest_lat        REAL NOT NULL DEFAULT 12.9716,
      dest_lng        REAL NOT NULL DEFAULT 77.5946,
      platform        TEXT NOT NULL,
      ride_type       TEXT NOT NULL DEFAULT 'cab',
      fare            REAL NOT NULL,
      duration_min    INTEGER NOT NULL,
      surge_multiplier REAL NOT NULL DEFAULT 1.0
    );

    CREATE TABLE IF NOT EXISTS recurring_schedules (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      label           TEXT NOT NULL,
      day_of_week     INTEGER NOT NULL,
      hour            INTEGER NOT NULL,
      minute          INTEGER NOT NULL,
      origin_label    TEXT NOT NULL,
      dest_label      TEXT NOT NULL,
      ride_type       TEXT NOT NULL DEFAULT 'cab',
      enabled         INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS food_history (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp       INTEGER NOT NULL,
      day_of_week     INTEGER NOT NULL,
      hour            INTEGER NOT NULL,
      minute          INTEGER NOT NULL,
      platform        TEXT NOT NULL,
      restaurant_id   TEXT NOT NULL,
      restaurant_name TEXT NOT NULL,
      cuisine_type    TEXT NOT NULL,
      items           TEXT NOT NULL,
      total_amount    REAL NOT NULL,
      delivery_min    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suggestions (
      id              TEXT PRIMARY KEY,
      type            TEXT NOT NULL,
      created_at      INTEGER NOT NULL,
      expires_at      INTEGER NOT NULL,
      payload         TEXT NOT NULL,
      status          TEXT NOT NULL DEFAULT 'active',
      confidence      REAL NOT NULL,
      reason_code     TEXT NOT NULL,
      reason_detail   TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      suggestion_id   TEXT NOT NULL,
      action          TEXT NOT NULL,
      edited_payload  TEXT,
      timestamp       INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cooldowns (
      type            TEXT PRIMARY KEY,
      last_triggered  INTEGER NOT NULL,
      last_action     TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS demo_state (
      key             TEXT PRIMARY KEY,
      value           TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ride_history_dow_hour ON ride_history(day_of_week, hour);
    CREATE INDEX IF NOT EXISTS idx_food_history_dow_hour ON food_history(day_of_week, hour);
    CREATE INDEX IF NOT EXISTS idx_suggestions_type_status ON suggestions(type, status);
    CREATE INDEX IF NOT EXISTS idx_feedback_suggestion ON feedback(suggestion_id);
  `);
}
