import { getDb } from "../db/client";

export interface CurrentTime {
  timestamp: number;
  date: Date;
  hour: number;
  minute: number;
  dayOfWeek: number; // 0=Sun..6=Sat
  isWeekday: boolean;
  todayStart: number;
}

export function getCurrentTime(): CurrentTime {
  let timestamp = Date.now();

  // Check demo override
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT value FROM demo_state WHERE key = 'scenario_time'`)
      .get() as { value: string } | undefined;
    if (row?.value) {
      const override = parseInt(row.value, 10);
      if (!isNaN(override) && override > 0) {
        timestamp = override;
      }
    }
  } catch {
    // DB might not be ready yet
  }

  const date = new Date(timestamp);
  const hour = date.getHours();
  const minute = date.getMinutes();
  const dayOfWeek = date.getDay();
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;

  const todayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

  return { timestamp, date, hour, minute, dayOfWeek, isWeekday, todayStart };
}

export function setDemoScenario(scenario: string): void {
  const db = getDb();
  let timestamp: number | null = null;

  const now = new Date();

  if (scenario === "morning_traffic") {
    // Monday 9:05 AM
    const d = new Date(now);
    // Set to next Monday
    const daysUntilMonday = ((1 - d.getDay()) + 7) % 7 || 7;
    d.setDate(d.getDate() + daysUntilMonday);
    d.setHours(9, 5, 0, 0);
    timestamp = d.getTime();
  } else if (scenario === "saturday_gym") {
    // Saturday 10:40 AM
    const d = new Date(now);
    const daysUntilSaturday = ((6 - d.getDay()) + 7) % 7 || 7;
    d.setDate(d.getDate() + daysUntilSaturday);
    d.setHours(10, 40, 0, 0);
    timestamp = d.getTime();
  } else if (scenario === "friday_dinner") {
    // Friday 8:15 PM
    const d = new Date(now);
    const daysUntilFriday = ((5 - d.getDay()) + 7) % 7 || 7;
    d.setDate(d.getDate() + daysUntilFriday);
    d.setHours(20, 15, 0, 0);
    timestamp = d.getTime();
  }
  // else "live" → clear override

  db.prepare(`INSERT OR REPLACE INTO demo_state (key, value) VALUES (?,?)`).run(
    "scenario_time",
    timestamp ? timestamp.toString() : ""
  );
}

export function minutesOfDay(hour: number, minute: number): number {
  return hour * 60 + minute;
}
