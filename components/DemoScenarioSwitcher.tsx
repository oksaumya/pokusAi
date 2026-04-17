"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ManualSchedulePanel from "./ManualSchedulePanel";

interface PlatformStatus {
  connected: boolean;
  lastScrape: { timestamp: number; tripsImported?: number; ordersImported?: number; status: string } | null;
}

interface RideSummary {
  total: number;
  avgFare: number;
  topDest: string | null;
  oldestMs: number | null;
  newestMs: number | null;
}

interface FoodSummary {
  total: number;
  avgAmount: number;
  topRestaurant: string | null;
  oldestMs: number | null;
  newestMs: number | null;
}

interface UberStatus {
  uber: PlatformStatus;
  rides: { scraped: number };
  rideSummary: RideSummary | null;
}

interface SwiggyStatus {
  swiggy: PlatformStatus;
  orders: { scraped: number };
  foodSummary: FoodSummary | null;
}

function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export default function DemoScenarioSwitcher() {
  const [uberStatus, setUberStatus] = useState<UberStatus | null>(null);
  const [swiggyStatus, setSwiggyStatus] = useState<SwiggyStatus | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const [uberRes, swiggyRes] = await Promise.all([
        fetch("/api/uber/status").then((r) => r.json()),
        fetch("/api/swiggy/status").then((r) => r.json()),
      ]);
      setUberStatus(uberRes);
      setSwiggyStatus(swiggyRes);
    } catch {
      // Silently fail
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 15_000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  // Replace the generic "Checking patterns..." message with the actual evaluation outcome
  useEffect(() => {
    function onEvalComplete(e: Event) {
      const ev = (e as CustomEvent<{ rideCount: number; foodCount: number; suggestionGenerated: boolean }>).detail;
      if (ev.suggestionGenerated) {
        setMessage("Pattern found — suggestion ready");
      } else if (ev.rideCount + ev.foodCount === 0) {
        setMessage("No data yet — import history first");
      } else if (ev.rideCount + ev.foodCount < 5) {
        setMessage("Not enough history — import more data");
      } else {
        setMessage("No pattern matched at this time");
      }
      setTimeout(() => setMessage(null), 4000);
    }
    window.addEventListener("pokus:evaluation-complete", onEvalComplete);
    return () => window.removeEventListener("pokus:evaluation-complete", onEvalComplete);
  }, []);

  async function handleAction(action: string) {
    if (loading) return;
    setLoading(action);
    setMessage(null);

    try {
      switch (action) {
        case "uber-login": {
          setMessage("Opening Chrome — log in to Uber...");
          const res = await fetch("/api/uber/auth", { method: "POST" });
          const data = await res.json();
          setMessage(data.success ? "Uber connected!" : "Login failed or timed out");
          break;
        }
        case "uber-import": {
          setMessage("Scraping Uber ride history...");
          const res = await fetch("/api/uber/import-trips", { method: "POST" });
          const data = await res.json();
          setMessage(`Imported ${data.imported ?? 0} rides`);
          break;
        }
        case "swiggy-login": {
          setMessage("Opening Chrome — log in to Swiggy...");
          const res = await fetch("/api/swiggy/auth", { method: "POST" });
          const data = await res.json();
          setMessage(data.success ? "Swiggy connected!" : "Login failed or timed out");
          break;
        }
        case "swiggy-import": {
          setMessage("Scraping Swiggy order history...");
          const res = await fetch("/api/swiggy/import-orders", { method: "POST" });
          const data = await res.json();
          setMessage(`Imported ${data.imported ?? 0} orders`);
          break;
        }
        case "live": {
          await fetch("/api/debug/scenario", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scenario: "live" }),
          });
          window.dispatchEvent(new CustomEvent("pokus:scenario-changed"));
          // Show "evaluating" immediately; pokus:evaluation-complete will replace this
          setMessage("Evaluating patterns...");
          break;
        }
      }
      await fetchStatus();
    } catch (err) {
      setMessage(`Error: ${String(err)}`);
    } finally {
      setLoading(null);
    }
  }

  const uberConnected = uberStatus?.uber?.connected ?? false;
  const swiggyConnected = swiggyStatus?.swiggy?.connected ?? false;
  const scrapedRides = uberStatus?.rides?.scraped ?? 0;
  const scrapedOrders = swiggyStatus?.orders?.scraped ?? 0;

  return (
    <aside className="w-[260px] flex-shrink-0 flex flex-col bg-sidebar-bg border-r border-sidebar-border overflow-hidden">
      {/* Logo */}
      <div className="px-5 pt-6 pb-5 border-b border-sidebar-border">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-indigo-700 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20 flex-shrink-0">
            <span className="text-white text-xs font-extrabold">P</span>
          </div>
          <div>
            <span className="text-sm font-bold text-sidebar-bright tracking-tight">
              PokusAI
            </span>
            <p className="text-[10px] text-sidebar-muted mt-0.5 leading-none">
              Proactive Assistant
            </p>
          </div>
        </div>
      </div>

      {/* Platforms */}
      <div className="px-5 pt-5 pb-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-muted">
          Platforms
        </span>
      </div>

      <div className="flex-1 px-3 space-y-3 overflow-y-auto no-scrollbar">
        {/* Uber */}
        <PlatformCard
          name="Uber"
          type="ride"
          connected={uberConnected}
          summary={uberStatus?.rideSummary ?? null}
          loading={loading}
          onLogin={() => handleAction("uber-login")}
          onImport={() => handleAction("uber-import")}
        />

        {/* Swiggy */}
        <PlatformCard
          name="Swiggy"
          type="food"
          connected={swiggyConnected}
          summary={swiggyStatus?.foodSummary ?? null}
          loading={loading}
          onLogin={() => handleAction("swiggy-login")}
          onImport={() => handleAction("swiggy-import")}
        />

        {/* Manual schedules */}
        <ManualSchedulePanel />

        {/* Evaluate now */}
        <div className="pt-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-muted px-1">
            Actions
          </span>
          <button
            onClick={() => handleAction("live")}
            disabled={!!loading || (scrapedRides === 0 && scrapedOrders === 0)}
            className="w-full mt-2 flex items-center gap-3 px-3.5 py-3 rounded-xl border border-sidebar-border bg-sidebar-surface text-sidebar-text hover:text-emerald-400 hover:bg-sidebar-hover hover:border-emerald-500/20 transition-all duration-200 disabled:opacity-25 disabled:cursor-not-allowed group"
          >
            <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-40 group-hover:opacity-60" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
            </span>
            <div className="text-left">
              <p className="text-xs font-semibold leading-none">Evaluate now</p>
              <p className="text-[10px] text-sidebar-muted mt-1 leading-none">
                Run pattern check
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Status message */}
      <AnimatePresence>
        {message && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="px-4 py-3 border-t border-sidebar-border"
          >
            <p className="text-[11px] text-sidebar-text leading-snug">{message}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <div className="px-5 py-4 border-t border-sidebar-border">
        <p className="text-[10px] text-sidebar-muted leading-relaxed">
          Connect platforms to import your real history. Suggestions are based entirely on your data.
        </p>
      </div>
    </aside>
  );
}

function PlatformCard({
  name,
  type,
  connected,
  summary,
  loading,
  onLogin,
  onImport,
}: {
  name: string;
  type: "ride" | "food";
  connected: boolean;
  summary: RideSummary | FoodSummary | null;
  loading: string | null;
  onLogin: () => void;
  onImport: () => void;
}) {
  const accent =
    type === "ride"
      ? { dot: "bg-blue-400", text: "text-blue-400", border: "border-blue-500/20", bg: "hover:bg-blue-950/20" }
      : { dot: "bg-orange-400", text: "text-orange-400", border: "border-orange-500/20", bg: "hover:bg-orange-950/20" };

  const isRide = type === "ride";
  const rideSummary = isRide ? (summary as RideSummary | null) : null;
  const foodSummary = !isRide ? (summary as FoodSummary | null) : null;

  const hasSummary = summary !== null;

  // Build date range string
  let dateRange: string | null = null;
  if (summary?.oldestMs && summary?.newestMs) {
    const from = fmtDate(summary.oldestMs);
    const to = fmtDate(summary.newestMs);
    dateRange = from === to ? from : `${from} – ${to}`;
  }

  return (
    <div className={`rounded-xl border ${connected ? accent.border : "border-sidebar-border"} bg-sidebar-surface p-3.5`}>
      {/* Header */}
      <div className="flex items-center gap-2.5 mb-2.5">
        <span className={`w-2 h-2 rounded-full ${connected ? accent.dot : "bg-sidebar-muted"}`} />
        <span className={`text-xs font-bold ${connected ? accent.text : "text-sidebar-muted"}`}>
          {name}
        </span>
        <span className={`ml-auto text-[10px] font-medium ${connected ? "text-emerald-400" : "text-sidebar-muted"}`}>
          {connected ? "Connected" : "Not connected"}
        </span>
      </div>

      {/* Data summary — shown after successful scrape */}
      {hasSummary && (
        <div className="mb-3 px-3 py-2.5 rounded-lg bg-sidebar-bg/60 border border-sidebar-border space-y-1.5">
          {/* Count */}
          <p className="text-[11px] text-sidebar-text">
            <span className="font-bold text-sidebar-bright">
              {summary!.total}
            </span>
            <span className="text-sidebar-muted">
              {" "}{isRide ? "rides imported" : "orders imported"}
            </span>
          </p>

          {/* Top destination / top restaurant */}
          {(rideSummary?.topDest || foodSummary?.topRestaurant) && (
            <p className="text-[11px] text-sidebar-muted flex items-center gap-1.5">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 opacity-60">
                {isRide
                  ? <><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/><circle cx="12" cy="9" r="2.5"/></>
                  : <><path d="M18 8h1a4 4 0 010 8h-1"/><path d="M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></>
                }
              </svg>
              <span className="truncate">
                {isRide ? rideSummary!.topDest : foodSummary!.topRestaurant}
              </span>
            </p>
          )}

          {/* Avg fare / avg order value */}
          <p className="text-[11px] text-sidebar-muted">
            {isRide
              ? <>Avg fare <span className="text-sidebar-text font-medium">₹{rideSummary!.avgFare}</span></>
              : <>Avg order <span className="text-sidebar-text font-medium">₹{foodSummary!.avgAmount}</span></>
            }
            {dateRange && (
              <span className="text-sidebar-muted/60 ml-2">· {dateRange}</span>
            )}
          </p>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        {!connected ? (
          <button
            onClick={onLogin}
            disabled={!!loading}
            className={`flex-1 text-[11px] font-semibold py-2 rounded-lg border ${accent.border} ${accent.text} ${accent.bg} transition-all disabled:opacity-30`}
          >
            {loading?.includes("login") ? "Opening..." : "Connect"}
          </button>
        ) : (
          <button
            onClick={onImport}
            disabled={!!loading}
            className={`flex-1 text-[11px] font-semibold py-2 rounded-lg border ${accent.border} ${accent.text} ${accent.bg} transition-all disabled:opacity-30`}
          >
            {loading?.includes("import") ? "Importing..." : hasSummary ? "Re-import" : "Import history"}
          </button>
        )}
      </div>
    </div>
  );
}
