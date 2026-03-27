"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface PlatformStatus {
  connected: boolean;
  lastScrape: { timestamp: number; tripsImported?: number; ordersImported?: number; status: string } | null;
}

interface UberStatus {
  uber: PlatformStatus;
  rides: { total: number; scraped: number; seeded: number };
}

interface SwiggyStatus {
  swiggy: PlatformStatus;
  orders: { total: number; scraped: number; seeded: number };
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
          const hasData = totalRides > 0 || totalOrders > 0;
          await fetch("/api/debug/scenario", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ scenario: "live" }),
          });
          window.dispatchEvent(new CustomEvent("pokus:scenario-changed"));
          setMessage(hasData ? "Checking patterns..." : "No data imported yet");
          // Auto-clear message after 3s since results arrive via SSE
          setTimeout(() => setMessage(null), 3000);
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
  const totalRides = uberStatus?.rides?.total ?? 0;
  const scrapedRides = uberStatus?.rides?.scraped ?? 0;
  const totalOrders = swiggyStatus?.orders?.total ?? 0;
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
          dataCount={totalRides}
          scrapedCount={scrapedRides}
          dataLabel="rides"
          loading={loading}
          onLogin={() => handleAction("uber-login")}
          onImport={() => handleAction("uber-import")}
        />

        {/* Swiggy */}
        <PlatformCard
          name="Swiggy"
          type="food"
          connected={swiggyConnected}
          dataCount={totalOrders}
          scrapedCount={scrapedOrders}
          dataLabel="orders"
          loading={loading}
          onLogin={() => handleAction("swiggy-login")}
          onImport={() => handleAction("swiggy-import")}
        />

        {/* Evaluate now */}
        <div className="pt-3">
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-muted px-1">
            Actions
          </span>
          <button
            onClick={() => handleAction("live")}
            disabled={!!loading || (totalRides === 0 && totalOrders === 0)}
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
          Connect platforms to import real data. Suggestions use your actual history.
        </p>
      </div>
    </aside>
  );
}

function PlatformCard({
  name,
  type,
  connected,
  dataCount,
  scrapedCount,
  dataLabel,
  loading,
  onLogin,
  onImport,
}: {
  name: string;
  type: "ride" | "food";
  connected: boolean;
  dataCount: number;
  scrapedCount: number;
  dataLabel: string;
  loading: string | null;
  onLogin: () => void;
  onImport: () => void;
}) {
  const accent = type === "ride"
    ? { dot: "bg-blue-400", text: "text-blue-400", border: "border-blue-500/20", bg: "hover:bg-blue-950/20", glow: "shadow-blue-500/10" }
    : { dot: "bg-orange-400", text: "text-orange-400", border: "border-orange-500/20", bg: "hover:bg-orange-950/20", glow: "shadow-orange-500/10" };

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

      {/* Data count */}
      {dataCount > 0 && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-sidebar-bg/60 border border-sidebar-border">
          <p className="text-[11px] text-sidebar-text">
            <span className="font-bold text-sidebar-bright">{scrapedCount}</span>
            <span className="text-sidebar-muted"> real {dataLabel}</span>
            {dataCount > scrapedCount && (
              <span className="text-sidebar-muted/50"> + {dataCount - scrapedCount} other</span>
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
            {loading?.includes("import") ? "Importing..." : "Import history"}
          </button>
        )}
      </div>
    </div>
  );
}
