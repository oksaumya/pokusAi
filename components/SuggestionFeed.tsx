"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { AnimatePresence } from "framer-motion";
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

export default function SuggestionFeed() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [connected, setConnected] = useState(false);
  const esRef = useRef<EventSource | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
    }

    const es = new EventSource("/api/suggestions/stream");
    esRef.current = es;

    es.addEventListener("open", () => setConnected(true));

    es.addEventListener("suggestion", (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data) as {
          type: string;
          action: string;
          suggestion?: Suggestion;
        };

        if (data.action === "new" && data.suggestion) {
          setSuggestions((prev) => {
            if (prev.some((s) => s.id === data.suggestion!.id)) return prev;
            const filtered = prev.filter((s) => s.type !== data.type);
            return [...filtered, data.suggestion!];
          });
        } else if (data.action === "expired" || data.action === "resolved") {
          setSuggestions((prev) =>
            prev.filter((s) => s.type !== data.type)
          );
        }
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener("error", () => {
      setConnected(false);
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

  // Listen for scenario changes — reconnect SSE so the initial
  // "send all active suggestions on connect" picks up the new card
  useEffect(() => {
    function onScenarioChanged() {
      setSuggestions([]);
      // Give triggerImmediateTick() ~800ms to finish writing to DB, then reconnect
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = setTimeout(() => {
        connect();
      }, 800);
    }

    window.addEventListener("pokus:scenario-changed", onScenarioChanged);
    return () => window.removeEventListener("pokus:scenario-changed", onScenarioChanged);
  }, [connect]);

  const handleDismiss = (id: string) => {
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleConfirm = (id: string) => {
    setSuggestions((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <div className="space-y-4">
      <AnimatePresence mode="popLayout">
        {suggestions.length === 0 ? (
          <EmptyState key="empty" />
        ) : (
          suggestions.map((suggestion) =>
            suggestion.type === "ride" ? (
              <RideSuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                onDismiss={() => handleDismiss(suggestion.id)}
                onConfirm={() => handleConfirm(suggestion.id)}
              />
            ) : (
              <FoodSuggestionCard
                key={suggestion.id}
                suggestion={suggestion}
                onDismiss={() => handleDismiss(suggestion.id)}
                onConfirm={() => handleConfirm(suggestion.id)}
              />
            )
          )
        )}
      </AnimatePresence>
    </div>
  );
}
