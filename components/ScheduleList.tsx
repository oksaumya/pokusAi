"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ConfirmedState from "./ConfirmedState";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

interface Schedule {
  id: number;
  label: string;
  type: string;
  day_of_week: number;
  hour: number;
  minute: number;
  origin_label: string;
  dest_label: string;
  ride_type: string;
  enabled: number;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatTime(h: number, m: number) {
  const ampm = h >= 12 ? "PM" : "AM";
  const hour = h % 12 || 12;
  return `${hour}:${pad(m)} ${ampm}`;
}

export default function ScheduleList() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSchedules = useCallback(async () => {
    try {
      const res = await fetch("/api/schedules");
      const data = await res.json();
      setSchedules(data.schedules ?? []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedules();
    function onRefresh() { fetchSchedules(); }
    window.addEventListener("pokus:schedules-changed", onRefresh);
    return () => window.removeEventListener("pokus:schedules-changed", onRefresh);
  }, [fetchSchedules]);

  async function handleToggle(id: number, current: number) {
    const enabled = current === 0;
    await fetch("/api/schedules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, enabled }),
    });
    setSchedules((s) => s.map((x) => (x.id === id ? { ...x, enabled: enabled ? 1 : 0 } : x)));
  }

  async function handleDelete(id: number) {
    await fetch(`/api/schedules?id=${id}`, { method: "DELETE" });
    setSchedules((s) => s.filter((x) => x.id !== id));
  }

  if (loading || schedules.length === 0) return null;

  const enabled = schedules.filter((s) => s.enabled);
  const disabled = schedules.filter((s) => !s.enabled);
  const ordered = [...enabled, ...disabled];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-dark-border" />
        <span className="text-[11px] font-semibold uppercase tracking-widest text-text-muted">
          Scheduled scenarios
        </span>
        <div className="flex-1 h-px bg-dark-border" />
      </div>

      <AnimatePresence>
        {ordered.map((s, i) => (
          <motion.div
            key={s.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ delay: i * 0.04, duration: 0.22 }}
          >
            <ScheduleCard
              schedule={s}
              onToggle={handleToggle}
              onDelete={handleDelete}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function ScheduleCard({
  schedule: s,
  onToggle,
  onDelete,
}: {
  schedule: Schedule;
  onToggle: (id: number, enabled: number) => void;
  onDelete: (id: number) => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const isFood = s.type === "food";
  const isEnabled = s.enabled === 1;

  const accent = isFood
    ? {
        card: isEnabled ? "card-food" : "card",
        border: isEnabled ? "border-orange-500/25" : "border-dark-border",
        iconBg: "bg-orange-500/10",
        badge: "bg-orange-500/10 border-orange-500/20 text-orange-400",
        btn: "btn-food",
      }
    : {
        card: isEnabled ? "card-ride" : "card",
        border: isEnabled ? "border-blue-500/25" : "border-dark-border",
        iconBg: "bg-blue-500/10",
        badge: "bg-blue-500/10 border-blue-500/20 text-blue-400",
        btn: "btn-ride",
      };

  const confirmMessage = isFood
    ? `${s.origin_label} · ${s.dest_label} — order confirmed for ${DAYS[s.day_of_week]} at ${formatTime(s.hour, s.minute)}`
    : `Ride to ${s.dest_label} confirmed for ${DAYS[s.day_of_week]} at ${formatTime(s.hour, s.minute)}`;

  return (
    <div className={`${isEnabled ? accent.card : "card"} overflow-hidden transition-all duration-200 ${!isEnabled && !confirmed ? "opacity-50" : ""}`}>
      <AnimatePresence mode="wait" initial={false}>
        {confirmed ? (
          <motion.div
            key="confirmed"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="p-6"
          >
            <ConfirmedState
              title={isFood ? "Order placed!" : "Ride confirmed!"}
              message={confirmMessage}
              onDone={() => setConfirmed(false)}
            />
          </motion.div>
        ) : (
          <motion.div
            key="content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
      {/* Card body */}
      <div className="px-5 pt-5 pb-4 flex items-start gap-4">
        {/* Icon */}
        <div className={`w-10 h-10 rounded-xl ${accent.iconBg} flex items-center justify-center flex-shrink-0 border ${accent.border}`}>
          <span className="text-lg">{isFood ? "🍔" : "🚗"}</span>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-sm font-semibold text-text-primary leading-none">{s.label}</h3>
            {!isEnabled && (
              <span className="text-[10px] text-text-muted bg-dark-surface border border-dark-border px-1.5 py-0.5 rounded-md">
                Disabled
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mb-2">
            <span className="text-[12px] text-text-secondary font-medium">{DAYS[s.day_of_week]}</span>
            <span className="text-text-muted text-[12px]">·</span>
            <span className="text-[12px] text-text-secondary font-medium">{formatTime(s.hour, s.minute)}</span>
          </div>

          {isFood ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12px] text-text-muted">{s.origin_label}</span>
              <span className="text-text-muted/40 text-[12px]">·</span>
              <span className="text-[12px] text-text-muted">{s.dest_label}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border capitalize ${accent.badge}`}>
                {s.ride_type}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[12px] text-text-muted truncate max-w-[110px]">{s.origin_label}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-text-muted/40 flex-shrink-0">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/>
              </svg>
              <span className="text-[12px] text-text-muted truncate max-w-[110px]">{s.dest_label}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full border capitalize ${accent.badge}`}>
                {s.ride_type}
              </span>
            </div>
          )}
        </div>

        {/* Secondary actions */}
        <div className="flex flex-col gap-1 flex-shrink-0">
          <button
            onClick={() => onToggle(s.id, s.enabled)}
            title={isEnabled ? "Disable" : "Enable"}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-dark-hover text-text-muted hover:text-text-secondary transition-colors"
          >
            {isEnabled ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>
              </svg>
            )}
          </button>
          <button
            onClick={() => onDelete(s.id)}
            title="Delete"
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-500/10 text-text-muted hover:text-red-400 transition-colors"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/>
              <path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/>
            </svg>
          </button>
        </div>
      </div>

      {/* Day-of-week indicator */}
      <div className="px-5 pb-4 flex items-center gap-1">
        {DAY_SHORT.map((d, i) => (
          <span
            key={i}
            className={`text-[9px] w-6 h-5 flex items-center justify-center rounded font-semibold transition-colors ${
              i === s.day_of_week
                ? isFood
                  ? "bg-orange-500/20 text-orange-300"
                  : "bg-blue-500/20 text-blue-300"
                : "text-text-muted/25"
            }`}
          >
            {d}
          </span>
        ))}
      </div>

      {/* Confirm footer */}
      <div className="px-5 pb-5 border-t border-dark-border pt-4">
        <button
          onClick={() => setConfirmed(true)}
          disabled={!isEnabled}
          className={`${accent.btn} w-full text-sm flex items-center justify-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed`}
        >
          {isFood ? "Confirm order" : "Confirm ride"}
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M2 7h10M8 3l4 4-4 4" />
          </svg>
        </button>
      </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
