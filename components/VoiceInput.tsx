"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Props {
  onScenario: (id: string) => void;
  disabled: boolean;
}

const VOICE_MAP = [
  { keywords: ["morning", "commute", "office", "work", "weekday"], id: "morning_traffic", label: "Morning commute" },
  { keywords: ["gym", "saturday", "workout", "fitness"], id: "saturday_gym", label: "Saturday gym" },
  { keywords: ["biryani", "friday", "dinner", "food", "order"], id: "friday_dinner", label: "Friday biryani" },
  { keywords: ["live", "now", "real", "current", "reset"], id: "live", label: "Live mode" },
];

export default function VoiceInput({ onScenario, disabled }: Props) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [matchedLabel, setMatchedLabel] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    setSupported(
      typeof window !== "undefined" &&
        ("SpeechRecognition" in window || "webkitSpeechRecognition" in window)
    );
  }, []);

  if (!supported) return null;

  function start() {
    if (disabled || listening) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    const recognition = new SR();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-IN";
    recognitionRef.current = recognition;

    setListening(true);
    setTranscript("");
    setMatchedLabel(null);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (e: any) => {
      const t = Array.from(e.results as unknown[])
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((r: any) => r[0].transcript)
        .join(" ")
        .toLowerCase();
      setTranscript(t);

      if (e.results[e.results.length - 1].isFinal) {
        for (const entry of VOICE_MAP) {
          if (entry.keywords.some((k) => t.includes(k))) {
            setMatchedLabel(entry.label);
            onScenario(entry.id);
            return;
          }
        }
      }
    };

    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.start();
  }

  function stop() {
    recognitionRef.current?.stop();
    setListening(false);
  }

  return (
    <div className="px-4 pb-3 pt-2 border-t border-[#1e2d45]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#2a3a50] mb-2">
        Voice trigger
      </p>

      <button
        onClick={listening ? stop : start}
        disabled={disabled}
        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-all duration-150 disabled:opacity-40 ${
          listening
            ? "border-red-500/50 bg-red-950/30 text-red-400"
            : "border-[#1e2d45] bg-[#0c1220] text-[#4a6080] hover:text-[#94aac0] hover:bg-[#131f33]"
        }`}
      >
        <motion.div
          animate={listening ? { scale: [1, 1.25, 1] } : { scale: 1 }}
          transition={{ duration: 0.7, repeat: listening ? Infinity : 0, ease: "easeInOut" }}
          className="flex-shrink-0"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
            <rect x="4.5" y="0.75" width="5" height="7.5" rx="2.5" />
            <path d="M2 7c0 2.76 2.24 5 5 5s5-2.24 5-5" />
            <line x1="7" y1="12" x2="7" y2="13.5" />
          </svg>
        </motion.div>

        <span className="text-xs font-medium leading-none">
          {listening ? "Listening…" : "Say a scenario"}
        </span>

        {listening && (
          <div className="ml-auto flex items-end gap-[2px] h-3">
            {[3, 5, 4, 6, 3].map((h, i) => (
              <motion.div
                key={i}
                className="w-[2px] bg-red-400 rounded-full"
                animate={{ height: [h, h + 4, h] }}
                transition={{ duration: 0.5, delay: i * 0.1, repeat: Infinity, ease: "easeInOut" }}
                style={{ height: h }}
              />
            ))}
          </div>
        )}
      </button>

      <AnimatePresence>
        {transcript && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`text-[10px] mt-1.5 truncate ${matchedLabel ? "text-emerald-400" : "text-[#4a6080]"}`}
          >
            {matchedLabel ? `✓ ${matchedLabel}` : `"${transcript}"`}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
