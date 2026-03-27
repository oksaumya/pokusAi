/**
 * HTTP client for the Python ML service (FastAPI on :8000).
 * Called by the trigger loop for pattern analysis and LLM reasoning.
 * Falls back gracefully if the service is unavailable.
 */

import { logger } from "../utils/logger";

const ML_SERVICE_URL = process.env.ML_SERVICE_URL ?? "http://localhost:8000";
const ANALYZE_TIMEOUT_MS = 2_000;   // pattern analysis is pure NumPy — fast
const REASONING_TIMEOUT_MS = 8_000; // reasoning calls Claude API — needs more time

// ── Types mirroring python/models.py ─────────────────────────────────────────

export interface PatternEvent {
  timestamp_ms: number;
  day_of_week: number;
  hour: number;
  minute: number;
}

export interface PatternAnalysisResult {
  confidence: number;
  match_count: number;
  scores: number[];
}

export type RideReasoningContext = {
  type: "ride";
  dest: string;
  origin: string;
  match_count: number;
  confidence: number;
  day_label: string;
  time_label: string;
  traffic_delay_min: number;
  has_calendar_signal: boolean;
};

export type FoodReasoningContext = {
  type: "food";
  restaurant_name: string;
  cuisine: string;
  recent_count: number;
  confidence: number;
  day_name: string;
  meal_type: string;
  is_delayed: boolean;
  delay_minutes: number;
};

export interface ReasoningResult {
  reasoning: string;
  source: "llm" | "fallback";
  model?: string;
  tokens_used?: number;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const res = await fetch(`${ML_SERVICE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) {
      const errorBody = await res.text().catch(() => "(unreadable)");
      logger.error("mlServiceClient", `${path} returned ${res.status}: ${errorBody}`);
      return null;
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      logger.warn("mlServiceClient", `${path} timed out after ${timeoutMs}ms`);
    } else {
      logger.warn("mlServiceClient", `${path} unreachable — using fallback`, err);
    }
    return null;
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function analyzePattern(
  events: PatternEvent[],
  queryDayOfWeek: number,
  queryHour: number,
  queryMinute: number,
  queryTimestampMs: number
): Promise<PatternAnalysisResult | null> {
  return post<PatternAnalysisResult>("/analyze", {
    events,
    query_day_of_week: queryDayOfWeek,
    query_hour: queryHour,
    query_minute: queryMinute,
    query_timestamp_ms: queryTimestampMs,
  }, ANALYZE_TIMEOUT_MS);
}

export async function generateReasoning(
  context: RideReasoningContext | FoodReasoningContext,
  fallback: string
): Promise<string> {
  const result = await post<ReasoningResult>("/reasoning", { context, fallback }, REASONING_TIMEOUT_MS);
  if (result) {
    logger.debug("mlServiceClient", `Reasoning source: ${result.source}`);
    return result.reasoning;
  }
  return fallback;
}
