"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { Suggestion } from "./SuggestionFeed";
import ConfirmedState from "./ConfirmedState";
import { RESTAURANTS } from "@/lib/seed/patterns";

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
}

interface Props {
  open: boolean;
  onClose: () => void;
  suggestion: Suggestion;
  payload: FoodPayload;
  selectedPlatform: string;
  onConfirm: () => void;
}

const CUISINE_EMOJI: Record<string, string> = {
  Biryani: "🍛", Healthy: "🥗", Chinese: "🍜",
  "Fast Food": "🍔", "South Indian": "🥞", Indian: "🫕",
};

export default function FoodEditDrawer({ open, onClose, suggestion, payload, selectedPlatform, onConfirm }: Props) {
  const [restaurantId, setRestaurantId] = useState(payload.restaurantId);
  const [selectedItems, setSelectedItems] = useState<string[]>(payload.items.map((i) => i.name));
  const [platform, setPlatform] = useState(selectedPlatform);
  const [confirmed, setConfirmed] = useState(false);

  const currentRestaurant = RESTAURANTS.find((r) => r.id === restaurantId);
  const selectedOption = payload.platforms.find((p) => p.platform === platform) ?? payload.platforms[0];
  const selectedItemsTotal =
    currentRestaurant?.items.filter((i) => selectedItems.includes(i.name)).reduce((s, i) => s + i.price, 0) ?? 0;

  function toggleItem(name: string) {
    setSelectedItems((prev) => prev.includes(name) ? prev.filter((i) => i !== name) : [...prev, name]);
  }

  function handleRestaurantChange(id: string) {
    setRestaurantId(id);
    setSelectedItems([]);
  }

  async function handleConfirm() {
    const items = currentRestaurant?.items.filter((i) => selectedItems.includes(i.name)) ?? [];
    await fetch("/api/edit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        suggestionId: suggestion.id,
        type: "food",
        editedPayload: { restaurantId, restaurantName: currentRestaurant?.name, items, platform },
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
            className="fixed inset-0 bg-black/40 z-50 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="fixed bottom-0 left-0 right-0 z-50 bg-white rounded-t-3xl shadow-2xl max-w-lg mx-auto max-h-[90vh] flex flex-col"
          >
            <div className="pt-3 pb-1 flex justify-center flex-shrink-0">
              <div className="w-10 h-1 bg-slate-200 rounded-full" />
            </div>

            <div className="overflow-y-auto flex-1 px-6 pb-4">
              {confirmed ? (
                <ConfirmedState
                  message={`${selectedItems.join(", ")} · ${currentRestaurant?.name} · ${selectedOption?.displayName} · ~${selectedOption?.deliveryEta} min`}
                  onDone={() => { onClose(); onConfirm(); }}
                />
              ) : (
                <>
                  <div className="flex items-center justify-between mb-6 pt-2">
                    <h3 className="text-lg font-bold text-slate-900">Edit order</h3>
                    <button
                      onClick={onClose}
                      className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors"
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                        <path d="M1 1l10 10M11 1L1 11" />
                      </svg>
                    </button>
                  </div>

                  <div className="space-y-6">
                    <div>
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Restaurant</label>
                      <div className="grid grid-cols-2 gap-2">
                        {RESTAURANTS.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => handleRestaurantChange(r.id)}
                            className={`px-3 py-3 rounded-xl text-left border-2 transition-all ${
                              restaurantId === r.id
                                ? "border-orange-400 bg-orange-50"
                                : "border-slate-100 bg-white hover:border-slate-200"
                            }`}
                          >
                            <div className="text-lg mb-0.5">{CUISINE_EMOJI[r.cuisine] ?? "🍽️"}</div>
                            <div className="text-xs font-semibold text-slate-800 truncate">{r.name}</div>
                            <div className="text-[11px] text-slate-400">{r.cuisine} · ~{r.avgDelivery} min</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    {currentRestaurant && (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Items</label>
                          {selectedItemsTotal > 0 && (
                            <span className="text-xs font-bold text-slate-700">₹{selectedItemsTotal}</span>
                          )}
                        </div>
                        <div className="space-y-2">
                          {currentRestaurant.items.map((item) => {
                            const isSelected = selectedItems.includes(item.name);
                            return (
                              <button
                                key={item.name}
                                onClick={() => toggleItem(item.name)}
                                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 transition-all ${
                                  isSelected ? "border-orange-400 bg-orange-50" : "border-slate-100 bg-white hover:border-slate-200"
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className={`w-4 h-4 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                                    isSelected ? "bg-orange-500 border-orange-500" : "border-slate-300"
                                  }`}>
                                    {isSelected && (
                                      <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10">
                                        <path d="M2 5l2.5 2.5L8 3" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                                      </svg>
                                    )}
                                  </div>
                                  <span className="text-sm text-slate-700 font-medium">{item.name}</span>
                                </div>
                                <span className="text-sm font-semibold text-slate-600">₹{item.price}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">Platform</label>
                      <div className="grid grid-cols-2 gap-2">
                        {payload.platforms.map((p) => (
                          <button
                            key={p.platform}
                            onClick={() => setPlatform(p.platform)}
                            className={`py-3 px-4 rounded-xl border-2 text-center transition-all ${
                              platform === p.platform
                                ? "border-orange-400 bg-orange-50"
                                : "border-slate-100 bg-white hover:border-slate-200"
                            }`}
                          >
                            <div className="text-sm font-bold text-slate-800">{p.displayName}</div>
                            <div className="text-xs text-slate-500 mt-0.5">~{p.deliveryEta} min</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {!confirmed && (
              <div className="px-6 pb-8 pt-4 border-t border-slate-100 flex gap-3 flex-shrink-0">
                <button onClick={onClose} className="btn-ghost flex-shrink-0 text-sm">Cancel</button>
                <button
                  onClick={handleConfirm}
                  disabled={selectedItems.length === 0}
                  className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-40 text-white font-semibold px-5 py-3 rounded-2xl active:scale-95 transition-all duration-150 shadow-sm text-sm flex items-center justify-center gap-2"
                >
                  Order on {selectedOption?.displayName}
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
