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

export default function RideSuggestionCard({ suggestion, onDismiss, onConfirm }: Props) {
  const payload = suggestion.payload as unknown as RidePayload;
  const [selectedPlatform, setSelectedPlatform] = useState(payload.recommendedPlatform);
  const [confirmed, setConfirmed] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const selected = payload.platforms.find((p) => p.platform === selectedPlatform) ?? payload.platforms[0];
  const confidencePct = Math.round(suggestion.confidence * 100);

  async function handleConfirm() {
    setConfirmed(true);
    await fetch("/api/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "ride" }),
    });
  }

  async function handleDismiss() {
    await fetch("/api/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "ride" }),
    });
    onDismiss();
  }

  if (confirmed) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="card border-l-4 border-l-blue-500 p-6"
      >
        <ConfirmedState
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
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="card border-l-4 border-l-blue-500 overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-xl flex-shrink-0 border border-blue-100">
                🚗
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-slate-900">Ride to {payload.dest}</h2>
                  <span className="text-[11px] bg-blue-50 text-blue-600 font-semibold px-2 py-0.5 rounded-full border border-blue-100">
                    {confidencePct}% match
                  </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <span className="text-xs text-slate-500">Leave {payload.departureTime}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-xs text-slate-500">{payload.tripDurationMin} min trip</span>
                  {payload.trafficDelayMin > 5 && (
                    <span className="inline-flex items-center gap-1 text-[11px] bg-amber-50 text-amber-700 font-semibold px-2 py-0.5 rounded-full border border-amber-200">
                      ⚠ +{payload.trafficDelayMin} min traffic
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={handleDismiss}
              className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-300 hover:text-slate-500 hover:bg-slate-100 transition-colors flex-shrink-0 mt-0.5"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                <path d="M1 1l10 10M11 1L1 11" />
              </svg>
            </button>
          </div>

          {/* Route */}
          <div className="flex items-center gap-3 px-4 py-3 bg-slate-50 rounded-xl mb-4 border border-slate-100">
            <div className="flex flex-col items-center gap-1 flex-shrink-0">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
              <div className="w-0.5 h-5 bg-slate-200" />
              <div className="w-2.5 h-2.5 rounded-full bg-slate-400" />
            </div>
            <div className="flex-1 flex flex-col gap-2 min-w-0">
              <span className="text-xs font-semibold text-slate-800 truncate">{payload.origin}</span>
              <span className="text-xs font-medium text-slate-500 truncate">{payload.dest}</span>
            </div>
            <span className="text-[11px] text-slate-500 capitalize bg-white px-2.5 py-1 rounded-lg border border-slate-200 flex-shrink-0">
              {payload.rideType}
            </span>
          </div>

          {(payload.dataSource === "mock" || payload.dataSource === "static") && (
            <p className="text-[11px] text-slate-400 mb-3 flex items-center gap-1">
              <span>○</span> Estimated prices · live data unavailable
            </p>
          )}

          <SuggestionReasoning text={suggestion.reason_detail} type="ride" />
        </div>

        {/* Platform comparison */}
        <div className="px-5 pb-4">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-3">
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
        <div className="px-5 pb-5 flex gap-2.5 border-t border-slate-50 pt-4">
          <button onClick={() => setEditOpen(true)} className="btn-ghost text-sm">
            Edit
          </button>
          <button
            onClick={handleConfirm}
            className="btn-primary flex-1 text-sm flex items-center justify-center gap-2"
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
