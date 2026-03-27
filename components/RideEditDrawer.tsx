"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { Suggestion } from "./SuggestionFeed";
import ConfirmedState from "./ConfirmedState";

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

interface Props {
  open: boolean;
  onClose: () => void;
  suggestion: Suggestion;
  payload: RidePayload;
  selectedPlatform: string;
  onConfirm: () => void;
}

const RIDE_TYPES = ["cab", "auto", "bike"];
const DESTINATIONS = ["Office", "Gym", "Phoenix Marketcity", "Kempegowda Airport", "Home"];
const RIDE_TYPE_ICONS: Record<string, string> = { cab: "🚕", auto: "🛺", bike: "🏍️" };

export default function RideEditDrawer({ open, onClose, suggestion, payload, selectedPlatform, onConfirm }: Props) {
  const [origin, setOrigin] = useState(payload.origin);
  const [dest, setDest] = useState(payload.dest);
  const [rideType, setRideType] = useState(payload.rideType);
  const [platform, setPlatform] = useState(selectedPlatform);
  const [confirmed, setConfirmed] = useState(false);

  const selectedOption = payload.platforms.find((p) => p.platform === platform) ?? payload.platforms[0];

  async function handleConfirm() {
    await fetch("/api/edit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        suggestionId: suggestion.id,
        type: "ride",
        editedPayload: { origin, dest, rideType, platform },
      }),
    });
    setConfirmed(true);
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-dark-raised rounded-t-3xl max-w-lg mx-auto max-h-[90vh] flex flex-col border-t border-x border-dark-border"
            style={{ boxShadow: "0 -8px 40px rgba(0,0,0,0.5)" }}
          >
            <div className="pt-3 pb-1 flex justify-center flex-shrink-0">
              <div className="w-10 h-1 bg-dark-border rounded-full" />
            </div>

            <div className="overflow-y-auto flex-1 px-6 pb-4">
              {confirmed ? (
                <ConfirmedState
                  message={`${selectedOption?.displayName} · ${dest} · leaving at ${payload.departureTime}`}
                  onDone={() => { onClose(); onConfirm(); }}
                />
              ) : (
                <>
                  <div className="flex items-center justify-between mb-6 pt-2">
                    <h3 className="text-lg font-bold text-text-primary">Edit ride</h3>
                    <button
                      onClick={onClose}
                      className="w-8 h-8 flex items-center justify-center rounded-full bg-dark-hover text-text-muted hover:bg-dark-active hover:text-text-secondary transition-colors"
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                        <path d="M1 1l10 10M11 1L1 11" />
                      </svg>
                    </button>
                  </div>

                  <div className="space-y-5">
                    <div>
                      <label className="text-[10px] font-semibold text-text-muted uppercase tracking-widest block mb-2">
                        From
                      </label>
                      <input
                        value={origin}
                        onChange={(e) => setOrigin(e.target.value)}
                        className="input-dark"
                        placeholder="Origin"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-text-muted uppercase tracking-widest block mb-2">
                        To
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {DESTINATIONS.filter((d) => d !== origin).slice(0, 5).map((d) => (
                          <button
                            key={d}
                            onClick={() => setDest(d)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                              dest === d
                                ? "border-blue-500/40 bg-blue-500/10 text-blue-400"
                                : "border-dark-border text-text-secondary hover:border-dark-border bg-dark-bg"
                            }`}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-text-muted uppercase tracking-widest block mb-2">
                        Ride type
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {RIDE_TYPES.map((t) => (
                          <button
                            key={t}
                            onClick={() => setRideType(t)}
                            className={`py-3 rounded-xl text-sm font-semibold border transition-all flex flex-col items-center gap-1 capitalize ${
                              rideType === t
                                ? "border-blue-500/40 bg-blue-500/10 text-blue-400"
                                : "border-dark-border text-text-secondary hover:border-dark-border bg-dark-bg"
                            }`}
                          >
                            <span className="text-lg">{RIDE_TYPE_ICONS[t]}</span>
                            <span>{t}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-text-muted uppercase tracking-widest block mb-2">
                        Platform
                      </label>
                      <div className="space-y-2">
                        {payload.platforms.map((p) => (
                          <button
                            key={p.platform}
                            onClick={() => setPlatform(p.platform)}
                            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 transition-all ${
                              platform === p.platform
                                ? "border-blue-500/40 bg-blue-500/10"
                                : "border-dark-border bg-dark-bg hover:bg-dark-hover"
                            }`}
                          >
                            <span className="text-sm font-semibold text-text-primary">
                              {p.displayName}
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-bold text-text-primary">
                                {p.price}
                              </span>
                              <span className="text-xs text-text-muted">{p.eta} min</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {!confirmed && (
              <div className="px-6 pb-8 pt-4 border-t border-dark-border flex gap-3 flex-shrink-0">
                <button onClick={onClose} className="btn-ghost flex-shrink-0 text-sm">
                  Cancel
                </button>
                <button
                  onClick={handleConfirm}
                  className="btn-ride flex-1 text-sm flex items-center justify-center gap-2"
                >
                  Confirm {selectedOption?.displayName}
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 7h10M8 3l4 4-4 4" />
                  </svg>
                </button>
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
