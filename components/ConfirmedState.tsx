"use client";
import { useEffect } from "react";
import { motion } from "framer-motion";

interface Props {
  title?: string;
  message: string;
  onDone: () => void;
}

export default function ConfirmedState({ title = "All set!", message, onDone }: Props) {
  useEffect(() => {
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className="flex flex-col items-center justify-center py-10 gap-4">
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 280, damping: 18 }}
        className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center glow-green"
      >
        <motion.svg
          className="w-10 h-10 text-white"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <motion.path
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.25, duration: 0.45, ease: "easeOut" }}
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 13l4 4L19 7"
          />
        </motion.svg>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
        className="text-center"
      >
        <p className="text-base font-semibold text-text-primary">{title}</p>
        <p className="text-sm text-text-secondary mt-1 max-w-xs leading-relaxed">
          {message}
        </p>
      </motion.div>
      <motion.div
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ delay: 0.5, duration: 3.5, ease: "linear" }}
        style={{ transformOrigin: "left" }}
        className="w-20 h-1 bg-emerald-500/40 rounded-full"
      />
    </div>
  );
}
