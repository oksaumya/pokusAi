"use client";

import SuggestionFeed from "@/components/SuggestionFeed";
import DemoScenarioSwitcher from "@/components/DemoScenarioSwitcher";

export default function Home() {
  return (
    <div className="flex h-screen overflow-hidden bg-[#0c1220]">
      {/* ── Left sidebar ── */}
      <DemoScenarioSwitcher />

      {/* ── Right panel ── */}
      <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
        {/* Top bar */}
        <header className="flex-shrink-0 bg-white border-b border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
          <div className="px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 bg-gradient-to-br from-indigo-500 to-indigo-700 rounded-lg flex items-center justify-center shadow-sm">
                <span className="text-white text-xs font-bold">P</span>
              </div>
              <div>
                <h1 className="text-sm font-bold text-slate-900 leading-none">PokusAI</h1>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-none">Proactive Assistant</p>
              </div>
            </div>
            <span className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
              Watching patterns
            </span>
          </div>
        </header>

        {/* Suggestion area */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-md mx-auto px-5 py-8">
            <SuggestionFeed />
          </div>
        </main>
      </div>
    </div>
  );
}
