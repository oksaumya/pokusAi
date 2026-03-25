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
}

export default function FoodSuggestionCard({ suggestion, onDismiss, onConfirm }: Props) {
  const payload = suggestion.payload as unknown as FoodPayload;
  const [selectedPlatform, setSelectedPlatform] = useState(payload.recommendedPlatform);
  const [confirmed, setConfirmed] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [showAlts, setShowAlts] = useState(false);

  const selected = payload.platforms.find((p) => p.platform === selectedPlatform) ?? payload.platforms[0];
  const itemNames = payload.items.map((i) => i.name).join(", ");
  const confidencePct = Math.round(suggestion.confidence * 100);

  async function handleConfirm() {
    setConfirmed(true);
    await fetch("/api/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "food" }),
    });
  }

  async function handleDismiss() {
    await fetch("/api/dismiss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ suggestionId: suggestion.id, type: "food" }),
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
        className="card border-l-4 border-l-orange-500 p-6"
      >
        <ConfirmedState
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
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -10, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="card border-l-4 border-l-orange-500 overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="w-10 h-10 bg-orange-50 rounded-xl flex items-center justify-center text-xl flex-shrink-0 border border-orange-100">
                🍛
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-slate-900">{payload.restaurantName}</h2>
                  <span className="text-[11px] bg-orange-50 text-orange-600 font-semibold px-2 py-0.5 rounded-full border border-orange-100">
                    {confidencePct}% match
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">{payload.cuisine}</p>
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

          {/* Items */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {payload.items.map((item) => (
              <span
                key={item.name}
                className="inline-flex items-center gap-1.5 text-xs bg-slate-50 border border-slate-100 text-slate-700 font-medium px-2.5 py-1 rounded-full"
              >
                {item.name}
                <span className="text-slate-400">₹{item.price}</span>
              </span>
            ))}
          </div>

          {/* Delivery delay warning */}
          {payload.isDelayed && (
            <div className="flex items-start gap-2.5 px-4 py-3 bg-amber-50 rounded-xl border border-amber-100 mb-4">
              <span className="text-amber-500 flex-shrink-0 mt-0.5">⚠</span>
              <p className="text-sm text-amber-800 leading-snug">
                Delivery is{" "}
                <span className="font-semibold">{Math.round(payload.deliveryDelayMin)} min longer than usual</span>{" "}
                — ordering now keeps you on schedule.
              </p>
            </div>
          )}

          <SuggestionReasoning text={suggestion.reason_detail} type="food" />
        </div>

        {/* Platform comparison */}
        <div className="px-5 pb-4">
          <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-3">Order via</p>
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
              className="text-xs text-slate-400 hover:text-slate-600 font-medium flex items-center gap-1.5 mb-2 transition-colors"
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
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-100"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-700 truncate">{alt.restaurantName}</p>
                      <p className="text-xs text-slate-400 truncate">{alt.items.map((i) => i.name).join(", ")}</p>
                    </div>
                    <div className="text-right flex-shrink-0 ml-3">
                      <p className="text-sm font-bold text-slate-800">₹{alt.totalPrice}</p>
                      <p className="text-xs text-slate-400">{alt.deliveryEta} min</p>
                    </div>
                  </div>
                ))}
              </motion.div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="px-5 pb-5 flex gap-2.5 border-t border-slate-50 pt-4">
          <button onClick={() => setEditOpen(true)} className="btn-ghost text-sm">
            Edit
          </button>
          <button
            onClick={handleConfirm}
            className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-semibold px-5 py-3 rounded-2xl active:scale-95 transition-all duration-150 shadow-sm text-sm flex items-center justify-center gap-2"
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
