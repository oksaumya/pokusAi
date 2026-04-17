"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import RideSuggestionCard from "./RideSuggestionCard";
import FoodSuggestionCard from "./FoodSuggestionCard";
import EmptyState from "./EmptyState";

export interface Suggestion {
  id: string;
  type: "ride" | "food";
  created_at: number;
  confidence: number;
  reason_code: string;
  reason_detail: string;
  payload: Record<string, unknown>;
}

interface EvaluationResult {
  rideCount: number;
  foodCount: number;
  suggestionGenerated: boolean;
}

export default function SuggestionFeed() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [evalResult, setEvalResult] = useState<EvaluationResult | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Track ids that are currently showing the ConfirmedState animation — don't remove them via SSE
  const confirmingIds = useRef(new Set<string>());

  const connect = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
    }

    const es = new EventSource("/api/suggestions/stream");
    esRef.current = es;

    es.addEventListener("suggestion", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data) as {
          type: string;
          action: string;
          suggestionId?: string;
          suggestion?: Suggestion;
          evaluation?: EvaluationResult;
        };

        if (data.action === "new" && data.suggestion) {
          // Clear any "no pattern" message when a suggestion arrives
          setEvalResult(null);
          setSuggestions((prev) => {
            if (prev.some((s) => s.id === data.suggestion!.id)) return prev;
            const filtered = prev.filter((s) => s.type !== data.type);
            return [...filtered, data.suggestion!];
          });
        } else if (data.action === "expired") {
          // Server-side TTL expiry — remove all of this type
          setSuggestions((prev) => prev.filter((s) => s.type !== data.type));
        } else if (data.action === "resolved" && data.suggestionId) {
          // Don't remove cards currently showing ConfirmedState animation
          if (!confirmingIds.current.has(data.suggestionId)) {
            setSuggestions((prev) => prev.filter((s) => s.id !== data.suggestionId));
          }
        } else if (data.action === "evaluation_complete" && data.evaluation) {
          // Always update so stale banners from prior evaluations never linger
          setEvalResult(data.evaluation.suggestionGenerated ? null : data.evaluation);
          // Notify the sidebar so it can show the actual outcome in its status message
          window.dispatchEvent(
            new CustomEvent("pokus:evaluation-complete", { detail: data.evaluation })
          );
        }
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener("error", () => {
      // EventSource auto-reconnects on error
    });
  }, []);

  // Initial connection
  useEffect(() => {
    connect();
    return () => {
      esRef.current?.close();
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, [connect]);

  // Listen for scenario changes — reconnect SSE
  useEffect(() => {
    function onScenarioChanged() {
      setSuggestions([]);
      setEvalResult(null);
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = setTimeout(() => {
        connect();
      }, 200);
    }

    window.addEventListener("pokus:scenario-changed", onScenarioChanged);
    return () => window.removeEventListener("pokus:scenario-changed", onScenarioChanged);
  }, [connect]);

  const handleDismiss = useCallback((id: string) => {
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  }, []);

  // Called when the user clicks Confirm — marks card as protected from SSE removal
  const handleConfirming = useCallback((id: string) => {
    confirmingIds.current.add(id);
  }, []);

  // Called when ConfirmedState finishes — removes from protection set and from list
  const handleConfirm = useCallback((id: string) => {
    confirmingIds.current.delete(id);
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  }, []);

  return (
    <div className="space-y-4">
      <AnimatePresence mode="popLayout">
        {/* Evaluation result banner — shows when no patterns found */}
        {evalResult && suggestions.length === 0 && (
          <EvaluationBanner
            key="eval-banner"
            result={evalResult}
            onDismiss={() => setEvalResult(null)}
          />
        )}

        {suggestions.length === 0 && !evalResult ? (
          <EmptyState key="empty" />
        ) : (
          suggestions.map((suggestion) =>
            suggestion.type === "ride" ? (
              <RideSuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                onDismiss={() => handleDismiss(suggestion.id)}
                onConfirming={() => handleConfirming(suggestion.id)}
                onConfirm={() => handleConfirm(suggestion.id)}
              />
            ) : (
              <FoodSuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                onDismiss={() => handleDismiss(suggestion.id)}
                onConfirming={() => handleConfirming(suggestion.id)}
                onConfirm={() => handleConfirm(suggestion.id)}
              />
            )
          )
        )}
      </AnimatePresence>
    </div>
  );
}

function EvaluationBanner({
  result,
  onDismiss,
}: {
  result: EvaluationResult;
  onDismiss: () => void;
}) {
  const totalData = result.rideCount + result.foodCount;
  const hasNoData = totalData === 0;

  let title: string;
  let description: string;
  let icon: React.ReactNode;

  const hasRides = result.rideCount > 0;
  const hasFood = result.foodCount > 0;

  if (hasNoData) {
    title = "Not enough data";
    description =
      "Import your real Uber or Swiggy history from the sidebar. Suggestions need at least a few past rides or orders to find a pattern.";
    icon = (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 0v3.75m-16.5-3.75v3.75m16.5 0v3.75C20.25 16.153 16.556 18 12 18s-8.25-1.847-8.25-4.125v-3.75m16.5 0c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125" />
      </svg>
    );
  } else if ((hasRides || hasFood) && result.rideCount + result.foodCount < 5) {
    title = "Not enough data to find a pattern";
    description = `Only ${result.rideCount + result.foodCount} record${result.rideCount + result.foodCount !== 1 ? "s" : ""} found. Import more history — suggestions need repeated behavior at consistent times to learn from.`;
    icon = (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
      </svg>
    );
  } else {
    title = "No pattern matched right now";
    description = `Checked ${result.rideCount > 0 ? `${result.rideCount} ride${result.rideCount !== 1 ? "s" : ""}` : ""}${result.rideCount > 0 && result.foodCount > 0 ? " and " : ""}${result.foodCount > 0 ? `${result.foodCount} order${result.foodCount !== 1 ? "s" : ""}` : ""}. Your history doesn't show a strong habit at this time — try again when you'd typically book.`;
    icon = (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
      </svg>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      className="card px-5 py-5"
    >
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-dark-surface border border-dark-border flex items-center justify-center text-text-muted flex-shrink-0">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-text-primary mb-1">{title}</h3>
          <p className="text-[13px] text-text-secondary leading-relaxed">
            {description}
          </p>

          {!hasNoData && (
            <div className="flex items-center gap-3 mt-3">
              {result.rideCount > 0 && (
                <span className="text-[11px] text-blue-400/80 bg-blue-500/10 border border-blue-500/15 px-2 py-0.5 rounded-full font-medium">
                  {result.rideCount} ride{result.rideCount !== 1 ? "s" : ""}
                </span>
              )}
              {result.foodCount > 0 && (
                <span className="text-[11px] text-orange-400/80 bg-orange-500/10 border border-orange-500/15 px-2 py-0.5 rounded-full font-medium">
                  {result.foodCount} order{result.foodCount !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          )}
        </div>
        <button
          onClick={onDismiss}
          className="w-6 h-6 flex items-center justify-center rounded-lg text-text-muted hover:text-text-secondary hover:bg-dark-hover transition-colors flex-shrink-0"
        >
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
            <path d="M1 1l10 10M11 1L1 11" />
          </svg>
        </button>
      </div>

    </motion.div>
  );
}
