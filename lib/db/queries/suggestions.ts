import { getDb } from "../client";

export interface SuggestionRow {
  id: string;
  type: string;
  created_at: number;
  expires_at: number;
  payload: string;
  status: string;
  confidence: number;
  reason_code: string;
  reason_detail: string;
}

export function getActiveSuggestion(type: string): SuggestionRow | null {
  const db = getDb();
  const now = Date.now();
  return (
    (db
      .prepare(
        `SELECT * FROM suggestions WHERE type = ? AND status = 'active' AND expires_at > ? ORDER BY created_at DESC LIMIT 1`
      )
      .get(type, now) as unknown as SuggestionRow | undefined) ?? null
  );
}

export function getAllActiveSuggestions(): SuggestionRow[] {
  const db = getDb();
  const now = Date.now();
  return db
    .prepare(
      `SELECT * FROM suggestions WHERE status = 'active' AND expires_at > ? ORDER BY created_at DESC`
    )
    .all(now) as unknown as SuggestionRow[];
}

export function insertSuggestion(row: SuggestionRow): void {
  const db = getDb();
  db.prepare(
    `INSERT OR REPLACE INTO suggestions
      (id, type, created_at, expires_at, payload, status, confidence, reason_code, reason_detail)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(
    row.id, row.type, row.created_at, row.expires_at, row.payload,
    row.status, row.confidence, row.reason_code, row.reason_detail
  );
}

export function updateSuggestionStatus(id: string, status: string): void {
  const db = getDb();
  db.prepare(`UPDATE suggestions SET status = ? WHERE id = ?`).run(status, id);
}

export function expireOldSuggestions(): void {
  const db = getDb();
  const now = Date.now();
  db.prepare(
    `UPDATE suggestions SET status = 'expired' WHERE status = 'active' AND expires_at <= ?`
  ).run(now);
}

export function hasConfirmedSuggestionToday(
  type: string,
  todayStart: number
): boolean {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM suggestions
       WHERE type = ? AND status = 'confirmed' AND created_at >= ?`
    )
    .get(type, todayStart) as unknown as { cnt: number };
  return row.cnt > 0;
}
