"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import VoiceInput from "./VoiceInput";

interface Scenario {
  id: string;
  type: "ride" | "food" | "live";
  label: string;
  time: string;
  day: string;
  description: string;
}

const SCENARIOS: Scenario[] = [
  {
    id: "morning_traffic",
    type: "ride",
    label: "Morning commute",
    time: "9:05 AM",
    day: "Monday",
    description: "Weekday ride to office with traffic delay",
  },
  {
    id: "saturday_gym",
    type: "ride",
    label: "Saturday gym",
    time: "10:40 AM",
    day: "Saturday",
    description: "Calendar-triggered gym ride",
  },
  {
    id: "friday_dinner",
    type: "food",
    label: "Friday biryani",
    time: "8:15 PM",
    day: "Friday",
    description: "Weekly biryani pattern detected",
  },
  {
    id: "live",
    type: "live",
    label: "Live mode",
    time: "Now",
    day: "Real time",
    description: "Use actual current time",
  },
];

const TYPE_DOT: Record<string, string> = {
  ride: "bg-blue-400",
  food: "bg-orange-400",
  live: "bg-emerald-400",
};

const TYPE_ACCENT: Record<string, string> = {
  ride: "border-blue-400",
  food: "border-orange-400",
  live: "border-emerald-400",
};

const TYPE_LABEL: Record<string, string> = {
  ride: "text-blue-400",
  food: "text-orange-400",
  live: "text-emerald-400",
};

export default function DemoScenarioSwitcher() {
  const [active, setActive] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);

  async function handleScenario(id: string) {
    if (loading) return;
    setLoading(id);
    setActive(id);
    try {
      await fetch("/api/debug/scenario", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario: id }),
      });
      // Signal SuggestionFeed to reconnect SSE so it picks up the new suggestion
      window.dispatchEvent(new CustomEvent("pokus:scenario-changed"));
    } finally {
      setLoading(null);
    }
  }

  return (
    <aside className="w-[220px] flex-shrink-0 flex flex-col bg-[#0c1220] border-r border-[#1e2d45] overflow-hidden">

      {/* Logo */}
      <div className="px-5 pt-5 pb-4 border-b border-[#1e2d45]">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 bg-gradient-to-br from-indigo-500 to-indigo-700 rounded-lg flex items-center justify-center shadow-md flex-shrink-0">
            <span className="text-white text-xs font-bold">P</span>
          </div>
          <span className="text-sm font-bold text-[#d4e0f0] tracking-tight">PokusAI</span>
        </div>
      </div>

      {/* Section label */}
      <div className="px-5 pt-5 pb-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#4a6080]">
          Demo scenarios
        </span>
      </div>

      {/* Scenario list */}
      <nav className="flex-1 px-2 space-y-0.5 overflow-y-auto">
        {SCENARIOS.map((s) => {
          const isActive = active === s.id;
          const isLoading = loading === s.id;

          return (
            <button
              key={s.id}
              onClick={() => handleScenario(s.id)}
              disabled={!!loading}
              className={`w-full text-left px-3 py-3 rounded-xl transition-all duration-150 group relative border-l-2 ${
                isActive
                  ? `${TYPE_ACCENT[s.type]} bg-[#1a2640]`
                  : "border-transparent hover:bg-[#131f33]"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {/* Status dot / spinner */}
                <div className="mt-[3px] flex-shrink-0">
                  {isLoading ? (
                    <span className="block w-2 h-2 border border-[#4a6080] border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span
                      className={`block w-2 h-2 rounded-full transition-colors ${
                        isActive ? TYPE_DOT[s.type] : "bg-[#2a3a50] group-hover:bg-[#3a4a60]"
                      }`}
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {/* Time + day row */}
                  <div className="flex items-baseline gap-1.5 mb-0.5">
                    <span className={`text-[11px] font-bold leading-none ${isActive ? TYPE_LABEL[s.type] : "text-[#94aac0] group-hover:text-[#b4c8d8]"} transition-colors`}>
                      {s.time}
                    </span>
                    <span className="text-[10px] text-[#4a6080] leading-none">{s.day}</span>
                  </div>

                  {/* Label */}
                  <p className={`text-xs font-semibold leading-snug truncate transition-colors ${
                    isActive ? "text-[#d4e0f0]" : "text-[#6a80a0] group-hover:text-[#8aa0b8]"
                  }`}>
                    {s.label}
                  </p>

                  {/* Description — only on active */}
                  <AnimatePresence initial={false}>
                    {isActive && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className={`text-[10px] leading-snug mt-1 ${TYPE_LABEL[s.type]}`}
                        style={{ overflow: "hidden" }}
                      >
                        {s.description}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Voice trigger */}
      <VoiceInput onScenario={handleScenario} disabled={!!loading} />

      {/* Footer */}
      <div className="px-5 py-4 border-t border-[#1e2d45]">
        <p className="text-[10px] text-[#2a3a50] leading-relaxed">
          Click a scenario or say it aloud.
        </p>
      </div>
    </aside>
  );
}
