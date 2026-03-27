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

// Predefined demo scenarios — time-travel to trigger specific patterns
const DEMO_SCENARIOS: Record<string, { hour: number; minute: number; dayOfWeek?: number }> = {
  morning_commute: { hour: 8, minute: 50 },       // Weekday morning → ride to office
  evening_commute: { hour: 18, minute: 40 },       // Weekday evening → ride home
  saturday_gym:    { hour: 10, minute: 40, dayOfWeek: 6 }, // Saturday → gym ride
  weekday_lunch:   { hour: 12, minute: 40 },       // Weekday → lunch order
  friday_dinner:   { hour: 20, minute: 25, dayOfWeek: 5 }, // Friday → biryani night
  weekend_dinner:  { hour: 20, minute: 25, dayOfWeek: 6 }, // Weekend → dinner
};

export function setDemoScenario(scenario: string): void {
  const db = getDb();

  if (scenario === "live" || !DEMO_SCENARIOS[scenario]) {
    // Clear override — use real current time
    db.prepare(`INSERT OR REPLACE INTO demo_state (key, value) VALUES (?,?)`).run(
      "scenario_time",
      ""
    );
    return;
  }

  const cfg = DEMO_SCENARIOS[scenario];
  const now = new Date();

  // If scenario specifies a day, find the nearest matching day
  if (cfg.dayOfWeek !== undefined) {
    const currentDay = now.getDay();
    let daysToAdd = cfg.dayOfWeek - currentDay;
    if (daysToAdd < 0) daysToAdd += 7;
    if (daysToAdd === 0 && now.getHours() > cfg.hour + 1) daysToAdd = 7; // already past → next week
    now.setDate(now.getDate() + daysToAdd);
  }

  now.setHours(cfg.hour, cfg.minute, 0, 0);
  const timestamp = now.getTime();

  db.prepare(`INSERT OR REPLACE INTO demo_state (key, value) VALUES (?,?)`).run(
    "scenario_time",
    String(timestamp)
  );
}

export function getDemoScenarios(): Array<{ id: string; label: string; description: string }> {
  return [
    { id: "morning_commute", label: "Morning Commute", description: "Weekday ~9 AM → ride to office" },
    { id: "evening_commute", label: "Evening Commute", description: "Weekday ~6:40 PM → ride home" },
    { id: "saturday_gym", label: "Saturday Gym", description: "Saturday ~10:40 AM → gym ride" },
    { id: "weekday_lunch", label: "Weekday Lunch", description: "Weekday ~12:40 PM → lunch order" },
    { id: "friday_dinner", label: "Friday Dinner", description: "Friday ~8:25 PM → biryani night" },
    { id: "weekend_dinner", label: "Weekend Dinner", description: "Weekend ~8:25 PM → dinner" },
    { id: "live", label: "Live", description: "Use real current time" },
  ];
}

export function minutesOfDay(hour: number, minute: number): number {
  return hour * 60 + minute;
}
