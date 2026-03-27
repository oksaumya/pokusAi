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

export function setDemoScenario(_scenario: string): void {
  const db = getDb();
  // "live" clears any time override — uses real current time
  db.prepare(`INSERT OR REPLACE INTO demo_state (key, value) VALUES (?,?)`).run(
    "scenario_time",
    ""
  );
}

export function minutesOfDay(hour: number, minute: number): number {
  return hour * 60 + minute;
}
