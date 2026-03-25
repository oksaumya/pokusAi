import { getCooldown, upsertCooldown } from "../db/queries/feedback";

const COOLDOWNS_MS = {
  confirmed: 4 * 60 * 60 * 1000,  // 4 hours
  dismissed: 30 * 60 * 1000,       // 30 minutes
  active: 15 * 60 * 1000,          // 15 minutes (in progress)
  ignored: 15 * 60 * 1000,         // 15 minutes
};

export function isCoolingDown(type: "ride" | "food", now: number): boolean {
  const cd = getCooldown(type);
  if (!cd) return false;

  const elapsed = now - cd.last_triggered;
  const limit =
    COOLDOWNS_MS[cd.last_action as keyof typeof COOLDOWNS_MS] ??
    COOLDOWNS_MS.active;

  return elapsed < limit;
}

export function setCooldown(
  type: "ride" | "food",
  now: number,
  action: string
): void {
  upsertCooldown(type, now, action);
}
