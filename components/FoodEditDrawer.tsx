"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { Suggestion } from "./SuggestionFeed";
import ConfirmedState from "./ConfirmedState";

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
  alternatives?: Array<{
    restaurantId: string;
    restaurantName: string;
    cuisine: string;
    items: Array<{ name: string; price: number }>;
    totalPrice: number;
    deliveryEta: number;
  }>;
}

interface Props {
  open: boolean;
  onClose: () => void;
  suggestion: Suggestion;
  payload: FoodPayload;
  selectedPlatform: string;
  onConfirm: () => void;
}

export default function FoodEditDrawer({ open, onClose, suggestion, payload, selectedPlatform, onConfirm }: Props) {
  const [selectedItems, setSelectedItems] = useState<string[]>(payload.items.map((i) => i.name));
  const [platform, setPlatform] = useState(selectedPlatform);
  const [confirmed, setConfirmed] = useState(false);

  const selectedOption = payload.platforms.find((p) => p.platform === platform) ?? payload.platforms[0];
  const selectedItemsTotal = payload.items
    .filter((i) => selectedItems.includes(i.name))
    .reduce((s, i) => s + i.price, 0);

  function toggleItem(name: string) {
    setSelectedItems((prev) =>
      prev.includes(name) ? prev.filter((i) => i !== name) : [...prev, name]
    );
  }

  async function handleConfirm() {
    const items = payload.items.filter((i) => selectedItems.includes(i.name));
    await fetch("/api/edit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        suggestionId: suggestion.id,
        type: "food",
        editedPayload: {
          restaurantId: payload.restaurantId,
          restaurantName: payload.restaurantName,
          items,
          platform,
        },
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
                  message={`${selectedItems.join(", ")} · ${payload.restaurantName} · ${selectedOption?.displayName} · ~${selectedOption?.deliveryEta} min`}
                  onDone={() => { onClose(); onConfirm(); }}
                />
              ) : (
                <>
                  <div className="flex items-center justify-between mb-6 pt-2">
                    <h3 className="text-lg font-bold text-text-primary">Edit order</h3>
                    <button
                      onClick={onClose}
                      className="w-8 h-8 flex items-center justify-center rounded-full bg-dark-hover text-text-muted hover:bg-dark-active hover:text-text-secondary transition-colors"
                    >
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                        <path d="M1 1l10 10M11 1L1 11" />
                      </svg>
                    </button>
                  </div>

                  <div className="space-y-6">
                    {/* Restaurant info */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-dark-bg/50 rounded-xl border border-dark-border">
                      <div className="w-10 h-10 bg-orange-500/10 rounded-xl flex items-center justify-center border border-orange-500/20 flex-shrink-0">
                        <svg className="w-5 h-5 text-orange-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.15c0 .415.336.75.75.75z" />
                        </svg>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text-primary truncate">
                          {payload.restaurantName}
                        </p>
                        <p className="text-xs text-text-muted">{payload.cuisine}</p>
                      </div>
                    </div>

                    {/* Items from the suggestion */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-[10px] font-semibold text-text-muted uppercase tracking-widest">
                          Items
                        </label>
                        {selectedItemsTotal > 0 && (
                          <span className="text-xs font-bold text-text-primary">
                            {selectedItemsTotal}
                          </span>
                        )}
                      </div>
                      <div className="space-y-2">
                        {payload.items.map((item) => {
                          const isSelected = selectedItems.includes(item.name);
                          return (
                            <button
                              key={item.name}
                              onClick={() => toggleItem(item.name)}
                              className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 transition-all ${
                                isSelected
                                  ? "border-orange-500/40 bg-orange-500/10"
                                  : "border-dark-border bg-dark-bg hover:bg-dark-hover"
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-4 h-4 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                                    isSelected
                                      ? "bg-orange-500 border-orange-500"
                                      : "border-text-muted"
                                  }`}
                                >
                                  {isSelected && (
                                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10">
                                      <path d="M2 5l2.5 2.5L8 3" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                </div>
                                <span className="text-sm text-text-primary font-medium">
                                  {item.name}
                                </span>
                              </div>
                              <span className="text-sm font-semibold text-text-secondary">
                                {item.price}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Platform */}
                    <div>
                      <label className="text-[10px] font-semibold text-text-muted uppercase tracking-widest block mb-2">
                        Platform
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {payload.platforms.map((p) => (
                          <button
                            key={p.platform}
                            onClick={() => setPlatform(p.platform)}
                            className={`py-3 px-4 rounded-xl border-2 text-center transition-all ${
                              platform === p.platform
                                ? "border-orange-500/40 bg-orange-500/10"
                                : "border-dark-border bg-dark-bg hover:bg-dark-hover"
                            }`}
                          >
                            <div className="text-sm font-bold text-text-primary">
                              {p.displayName}
                            </div>
                            <div className="text-xs text-text-muted mt-0.5">
                              ~{p.deliveryEta} min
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
                  disabled={selectedItems.length === 0}
                  className="btn-food flex-1 text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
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
