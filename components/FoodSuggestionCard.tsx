"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import type { Suggestion } from "./SuggestionFeed";
import SuggestionReasoning from "./SuggestionReasoning";
import PlatformComparison from "./PlatformComparison";
import ConfirmedState from "./ConfirmedState";
import FoodEditDrawer from "./FoodEditDrawer";

interface Props {
  suggestion: Suggestion;
  onDismiss: () => void;
  onConfirming: () => void;
  onConfirm: () => void;
}

interface FoodPayload {
  restaurantId: string;
  restaurantName: string;
  cuisine: string;
  items: Array<{ name: string; price: number }>;
  platforms: Array<{
    platform: string;
    displayName: string;
    totalPrice: number;
    deliveryEta: number;
    deliveryFee: number;
  }>;
  recommendedPlatform: string;
  alternatives: Array<{
    restaurantId: string;
    restaurantName: string;
    cuisine: string;
    platform: string;
    displayName: string;
    items: Array<{ name: string; price: number }>;
    totalPrice: number;
    deliveryEta: number;
  }>;
  deliveryDelayMin: number;
  isDelayed: boolean;
  avgOrderValue: number;
  dataSource: string;
}

export default function FoodSuggestionCard({ suggestion, onDismiss, onConfirming, onConfirm }: Props) {
  const payload = suggestion.payload as unknown as FoodPayload;
  const [selectedPlatform, setSelectedPlatform] = useState(payload.recommendedPlatform);
  const [confirmed, setConfirmed] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [showAlts, setShowAlts] = useState(false);

  const selected = payload.platforms.find((p) => p.platform === selectedPlatform) ?? payload.platforms[0];
  const itemNames = payload.items.map((i) => i.name).join(", ");
  const confidencePct = Math.round(suggestion.confidence * 100);

  async function handleConfirm() {
    onConfirming(); // protect this card from SSE-driven removal while ConfirmedState plays
    setConfirmed(true);
    await fetch("/api/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "food" }),
    });
  }

  function handleDismiss() {
    onDismiss(); // instant removal — no waiting for network
    fetch("/api/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "food" }),
    });
  }

  if (confirmed) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="card-food p-6"
      >
        <ConfirmedState
          title="Order placed!"
          message={`${itemNames} · ${payload.restaurantName} · ${selected.displayName} · ~${selected.deliveryEta} min`}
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
        className="card-food overflow-hidden glow-orange"
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-10 h-10 bg-orange-500/10 rounded-xl flex items-center justify-center border border-orange-500/20 flex-shrink-0">
                <svg className="w-5 h-5 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.25v-1.5m0 1.5c-1.355 0-2.697.056-4.024.166C6.845 8.51 6 9.473 6 10.608v2.513m6-4.871c1.355 0 2.697.056 4.024.166C17.155 8.51 18 9.473 18 10.608v2.513M15 8.25v-1.5m-6 1.5v-1.5m12 9.75l-1.5.75a3.354 3.354 0 01-3 0 3.354 3.354 0 00-3 0 3.354 3.354 0 01-3 0 3.354 3.354 0 00-3 0 3.354 3.354 0 01-3 0L3 16.5m15-3.379a48.474 48.474 0 00-6-.371c-2.032 0-4.034.126-6 .371m12 0c.39.049.777.102 1.163.16 1.07.16 1.837 1.094 1.837 2.175v5.169c0 .621-.504 1.125-1.125 1.125H4.125A1.125 1.125 0 013 20.625v-5.17c0-1.08.768-2.014 1.837-2.174A47.78 47.78 0 016 13.12M12.265 3.11a.375.375 0 11-.53 0L12 2.845l.265.265zm-3 0a.375.375 0 11-.53 0L9 2.845l.265.265zm6 0a.375.375 0 11-.53 0L15 2.845l.265.265z" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-text-primary">
                    {payload.restaurantName}
                  </h2>
                  <span className="text-[10px] bg-orange-500/10 text-orange-400 font-semibold px-2 py-0.5 rounded-full border border-orange-500/20">
                    {confidencePct}% match
                  </span>
                </div>
                <p className="text-xs text-text-muted mt-0.5">{payload.cuisine}</p>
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

          {/* Items */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {payload.items.map((item) => (
              <span
                key={item.name}
                className="inline-flex items-center gap-1.5 text-xs bg-dark-bg/50 border border-dark-border text-text-secondary font-medium px-2.5 py-1 rounded-full"
              >
                {item.name}
                <span className="text-text-muted">₹{item.price}</span>
              </span>
            ))}
          </div>

          {(payload.dataSource === "mock" || payload.dataSource === "static") && (
            <p className="text-[11px] text-text-muted mb-3 flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-text-muted" />
              Estimated prices · live data unavailable
            </p>
          )}

          {/* Delivery delay warning */}
          {payload.isDelayed && (
            <div className="flex items-start gap-2.5 px-4 py-3 bg-amber-500/5 rounded-xl border border-amber-500/20 mb-4">
              <svg className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
              <p className="text-[13px] text-amber-300/90 leading-snug">
                Delivery is{" "}
                <span className="font-semibold text-amber-300">
                  {Math.round(payload.deliveryDelayMin)} min longer than usual
                </span>{" "}
                — ordering now keeps you on schedule.
              </p>
            </div>
          )}

          <SuggestionReasoning text={suggestion.reason_detail} type="food" />
        </div>

        {/* Platform comparison */}
        <div className="px-5 pb-4">
          <p className="text-[10px] font-semibold text-text-muted uppercase tracking-widest mb-3">
            Order via
          </p>
          <PlatformComparison
            type="food"
            options={payload.platforms}
            recommended={payload.recommendedPlatform}
            selected={selectedPlatform}
            onSelect={setSelectedPlatform}
          />
        </div>

        {/* Alternatives */}
        {payload.alternatives?.length > 0 && (
          <div className="px-5 pb-4">
            <button
              onClick={() => setShowAlts((o) => !o)}
              className="text-xs text-text-muted hover:text-text-secondary font-medium flex items-center gap-1.5 mb-2 transition-colors"
            >
              <span>{showAlts ? "Hide" : "Show"} alternatives</span>
              <motion.span
                animate={{ rotate: showAlts ? 180 : 0 }}
                transition={{ duration: 0.2 }}
                className="text-[10px]"
              >
                ▼
              </motion.span>
            </button>
            {showAlts && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-2"
              >
                {payload.alternatives.map((alt) => (
                  <div
                    key={alt.restaurantId}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-dark-bg/50 border border-dark-border"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-primary truncate">
                        {alt.restaurantName}
                      </p>
                      <p className="text-xs text-text-muted truncate">
                        {alt.items.map((i) => i.name).join(", ")}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0 ml-3">
                      <p className="text-sm font-bold text-text-primary">
                        ₹{alt.totalPrice}
                      </p>
                      <p className="text-xs text-text-muted">{alt.deliveryEta} min</p>
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="px-5 pb-5 flex gap-2.5 border-t border-dark-border pt-4">
          <button onClick={() => setEditOpen(true)} className="btn-ghost text-sm">
            Edit
          </button>
          <button
            onClick={handleConfirm}
            className="btn-food flex-1 text-sm flex items-center justify-center gap-2"
          >
            Order on {selected?.displayName}
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 7h10M8 3l4 4-4 4" />
            </svg>
          </button>
        </div>
      </motion.div>

      <FoodEditDrawer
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
