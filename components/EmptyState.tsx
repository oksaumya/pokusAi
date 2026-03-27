"use client";
import { motion } from "framer-motion";

export default function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 select-none"
    >
      {/* Orbital rings */}
      <div className="relative mb-10 flex items-center justify-center w-28 h-28">
        {[52, 80, 108].map((size, i) => (
          <motion.div
            key={size}
            className="absolute rounded-full border border-indigo-500/20"
            style={{ width: size, height: size }}
            animate={{
              opacity: [0.15, 0.4, 0.15],
              scale: [0.97, 1.04, 0.97],
            }}
            transition={{
              duration: 3.2,
              delay: i * 0.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
        <div className="relative z-10 w-14 h-14 bg-dark-raised rounded-2xl border border-dark-border flex items-center justify-center shadow-lg shadow-indigo-500/10">
          <svg
            className="w-7 h-7 text-indigo-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z"
            />
          </svg>
        </div>
      </div>

      <h3 className="text-base font-semibold text-text-primary mb-2">
        Watching your patterns
      </h3>
      <p className="text-sm text-text-muted max-w-[280px] leading-relaxed">
        Connect Uber or Swiggy from the sidebar and import your history.
        Suggestions will appear here when a pattern matches.
      </p>

      <motion.div
        animate={{ x: [-4, 0, -4] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        className="mt-10 flex items-center gap-2 text-xs text-indigo-400/80 font-medium"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M10 3L5 8l5 5" />
        </svg>
        Connect a platform to begin
      </motion.div>
    </motion.div>
  );
}
