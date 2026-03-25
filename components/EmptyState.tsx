"use client";
import { motion } from "framer-motion";

export default function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className="flex flex-col items-center justify-center min-h-[55vh] text-center px-4 select-none"
    >
      {/* Pulsing rings */}
      <div className="relative mb-8 flex items-center justify-center w-24 h-24">
        {[48, 72, 96].map((size, i) => (
          <motion.div
            key={size}
            className="absolute rounded-full border border-indigo-200"
            style={{ width: size, height: size }}
            animate={{ opacity: [0.3, 0.7, 0.3], scale: [0.96, 1.03, 0.96] }}
            transition={{ duration: 2.8, delay: i * 0.45, repeat: Infinity, ease: "easeInOut" }}
          />
        ))}
        <div className="relative z-10 w-12 h-12 bg-white rounded-2xl shadow-[0_2px_16px_rgba(99,102,241,0.12)] border border-slate-100 flex items-center justify-center text-xl">
          🧠
        </div>
      </div>

      <h3 className="text-base font-semibold text-slate-700 mb-2">
        Watching your patterns
      </h3>
      <p className="text-sm text-slate-400 max-w-[230px] leading-relaxed">
        Pick a demo scenario on the left to see a suggestion appear here.
      </p>

      <motion.div
        animate={{ x: [-4, 0, -4] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        className="mt-8 flex items-center gap-2 text-xs text-indigo-400 font-medium"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 3L5 8l5 5" />
        </svg>
        Choose a scenario
      </motion.div>
    </motion.div>
  );
}
