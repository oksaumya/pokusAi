import { getDb } from "../client";

export interface FeedbackRow {
  id?: number;
  suggestion_id: string;
  action: string;
  edited_payload?: string | null;
  timestamp: number;
}

export interface CooldownRow {
  type: string;
  last_triggered: number;
  last_action: string;
}

export function insertFeedback(row: FeedbackRow): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO feedback (suggestion_id, action, edited_payload, timestamp)
     VALUES (?,?,?,?)`
  ).run(row.suggestion_id, row.action, row.edited_payload ?? null, row.timestamp);
}

export function getCooldown(type: string): CooldownRow | null {
  const db = getDb();
  return (
    (db
      .prepare(`SELECT * FROM cooldowns WHERE type = ?`)
      .get(type) as unknown as CooldownRow | undefined) ?? null
  );
}

export function upsertCooldown(type: string, lastTriggered: number, lastAction: string): void {
  const db = getDb();
  db.prepare(
    `INSERT OR REPLACE INTO cooldowns (type, last_triggered, last_action) VALUES (?,?,?)`
  ).run(type, lastTriggered, lastAction);
}

export function getRecentDismissalCount(
  type: string,
  windowMs: number
): number {
  const db = getDb();
  const since = Date.now() - windowMs;
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM feedback f
       JOIN suggestions s ON s.id = f.suggestion_id
       WHERE s.type = ? AND f.action = 'dismissed' AND f.timestamp >= ?`
    )
    .get(type, since) as unknown as { cnt: number };
  return row.cnt;
}

export function getDismissedSuggestionIds(): string[] {
  const db = getDb();
  const rows = db
    .prepare(`SELECT suggestion_id FROM feedback WHERE action = 'dismissed'`)
    .all() as { suggestion_id: string }[];
  return rows.map((r) => r.suggestion_id);
}
