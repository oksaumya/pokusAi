"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import type { Suggestion } from "./SuggestionFeed";
import SuggestionReasoning from "./SuggestionReasoning";
import PlatformComparison from "./PlatformComparison";
import ConfirmedState from "./ConfirmedState";
import RideEditDrawer from "./RideEditDrawer";

interface Props {
  suggestion: Suggestion;
  onDismiss: () => void;
  onConfirming: () => void;
  onConfirm: () => void;
}

interface RidePayload {
  origin: string;
  dest: string;
  rideType: string;
  departureTime: string;
  tripDurationMin: number;
  trafficDelayMin: number;
  platforms: Array<{
    platform: string;
    displayName: string;
    rideType: string;
    price: number;
    eta: number;
    surgeMultiplier: number;
  }>;
  recommendedPlatform: string;
  dataSource: string;
}

export default function RideSuggestionCard({ suggestion, onDismiss, onConfirming, onConfirm }: Props) {
  const payload = suggestion.payload as unknown as RidePayload;
  const [selectedPlatform, setSelectedPlatform] = useState(payload.recommendedPlatform);
  const [confirmed, setConfirmed] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const selected = payload.platforms.find((p) => p.platform === selectedPlatform) ?? payload.platforms[0];
  const confidencePct = Math.round(suggestion.confidence * 100);

  async function handleConfirm() {
    onConfirming(); // protect this card from SSE-driven removal while ConfirmedState plays
    setConfirmed(true);
    await fetch("/api/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "ride" }),
    });
  }

  function handleDismiss() {
    onDismiss(); // instant removal — no waiting for network
    fetch("/api/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "ride" }),
    });
  }

  if (confirmed) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="card-ride p-6"
      >
        <ConfirmedState
          title="Ride confirmed!"
          message={`${selected.displayName} · ${payload.dest} · leaving at ${payload.departureTime}`}
          onDone={onConfirm}
        />
      </motion.div>
    );
  }

  return (
    <>
      <motion.div
        layout
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="card-ride overflow-hidden glow-blue"
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center border border-blue-500/20 flex-shrink-0">
                <svg className="w-5 h-5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-text-primary">
                    Ride to {payload.dest}
                  </h2>
                  <span className="text-[10px] bg-blue-500/10 text-blue-400 font-semibold px-2 py-0.5 rounded-full border border-blue-500/20">
                    {confidencePct}% match
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="text-xs text-text-secondary">
                    Leave {payload.departureTime}
                  </span>
                  <span className="text-text-muted">·</span>
                  <span className="text-xs text-text-secondary">
                    {payload.tripDurationMin} min trip
                  </span>
                  {payload.trafficDelayMin > 5 && (
                    <span className="inline-flex items-center gap-1 text-[10px] bg-amber-500/10 text-amber-400 font-semibold px-2 py-0.5 rounded-full border border-amber-500/20">
                      +{payload.trafficDelayMin} min traffic
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={handleDismiss}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-text-muted hover:text-text-secondary hover:bg-dark-hover transition-colors flex-shrink-0 mt-0.5"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                <path d="M1 1l10 10M11 1L1 11" />
              </svg>
            </button>
          </div>

          {/* Route */}
          <div className="flex items-center gap-3 px-4 py-3 bg-dark-bg/50 rounded-xl mb-4 border border-dark-border">
            <div className="flex flex-col items-center gap-1 flex-shrink-0">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <div className="w-0.5 h-5 bg-dark-border" />
              <div className="w-2.5 h-2.5 rounded-full bg-text-muted" />
            </div>
            <div className="flex-1 flex flex-col gap-2 min-w-0">
              <span className="text-xs font-semibold text-text-primary truncate">
                {payload.origin}
              </span>
              <span className="text-xs font-medium text-text-secondary truncate">
                {payload.dest}
              </span>
            </div>
            <span className="text-[11px] text-text-muted capitalize bg-dark-bg px-2.5 py-1 rounded-lg border border-dark-border flex-shrink-0">
              {payload.rideType}
            </span>
          </div>

          {(payload.dataSource === "mock" || payload.dataSource === "static") && (
            <p className="text-[11px] text-text-muted mb-3 flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-text-muted" />
              Estimated prices · live data unavailable
            </p>
          )}

          <SuggestionReasoning text={suggestion.reason_detail} type="ride" />
        </div>

        {/* Platform comparison */}
        <div className="px-5 pb-4">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-widest mb-3">
            Choose your ride
          </p>
          <PlatformComparison
            type="ride"
            options={payload.platforms}
            recommended={payload.recommendedPlatform}
            selected={selectedPlatform}
            onSelect={setSelectedPlatform}
          />
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex gap-2.5 border-t border-dark-border pt-4">
          <button onClick={() => setEditOpen(true)} className="btn-ghost text-sm">
            Edit
          </button>
          <button
            onClick={handleConfirm}
            className="btn-ride flex-1 text-sm flex items-center justify-center gap-2"
          >
            Confirm {selected?.displayName}
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 7h10M8 3l4 4-4 4" />
            </svg>
          </button>
        </div>
      </motion.div>

      <RideEditDrawer
        open={editOpen}
        onClose={() => setEditOpen(false)}
        suggestion={suggestion}
        payload={payload}
        selectedPlatform={selectedPlatform}
        onConfirm={onConfirm}
      />
    </>
  );
}
