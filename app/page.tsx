"use client";

import SuggestionFeed from "@/components/SuggestionFeed";
import DemoScenarioSwitcher from "@/components/DemoScenarioSwitcher";
import ScenarioCalendar from "@/components/ScenarioCalendar";

export default function Home() {
  return (
    <div className="flex h-screen overflow-hidden bg-dark-bg">
      {/* Sidebar */}
      <DemoScenarioSwitcher />

      {/* Main panel */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex-shrink-0 border-b border-dark-border bg-dark-bg/80 backdrop-blur-xl">
          <div className="px-8 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-indigo-700 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
                <span className="text-white text-xs font-extrabold">P</span>
              </div>
              <div>
                <h1 className="text-sm font-bold text-text-primary leading-none tracking-tight">
                  PokusAI
                </h1>
                <p className="text-[11px] text-text-muted mt-0.5 leading-none">
                  Proactive Assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <span className="flex items-center gap-2 text-xs text-emerald-400 font-medium bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-full">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                Live · Learning your patterns
              </span>

              <div className="w-8 h-8 rounded-full bg-dark-surface border border-dark-border flex items-center justify-center text-text-muted text-xs font-bold">
                U
              </div>
            </div>
          </div>
        </header>

        {/* Suggestion area */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-lg mx-auto px-6 py-10 space-y-6">
            <SuggestionFeed />
            <ScenarioCalendar />
          </div>
        </main>
      </div>
    </div>
  );
}
