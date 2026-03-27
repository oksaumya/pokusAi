"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ConfirmedState from "./ConfirmedState";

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

const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];
const DAY_LABELS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function pad(n: number) { return String(n).padStart(2, "0"); }
function formatTime(h: number, m: number) {
  const ampm = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${pad(m)} ${ampm}`;
}

const todayDate = new Date();
todayDate.setHours(0, 0, 0, 0);

function isPastDate(year: number, month: number, day: number): boolean {
  const d = new Date(year, month, day);
  return d < todayDate;
}

function isTodayDate(year: number, month: number, day: number): boolean {
  const d = new Date(year, month, day);
  return d.getTime() === todayDate.getTime();
}

export default function ScenarioCalendar() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<number>(todayDate.getDate());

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

  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  function schedulesForDay(day: number): Schedule[] {
    const dow = new Date(viewYear, viewMonth, day).getDay();
    return schedules.filter((s) => s.day_of_week === dow && s.enabled === 1);
  }

  function prevMonth() {
    if (viewMonth === 0) { setViewYear((y) => y - 1); setViewMonth(11); }
    else setViewMonth((m) => m - 1);
    setSelectedDate(0);
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewYear((y) => y + 1); setViewMonth(0); }
    else setViewMonth((m) => m + 1);
    setSelectedDate(0);
  }

  if (loading || schedules.length === 0) return null;

  const selectedSchedules = selectedDate > 0 ? schedulesForDay(selectedDate) : [];
  const selectedIsPast = selectedDate > 0 && isPastDate(viewYear, viewMonth, selectedDate);

  return (
    <div className="space-y-3">
      {/* Section header */}
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-dark-border" />
        <span className="text-[11px] font-semibold uppercase tracking-widest text-text-muted">
          Scheduled scenarios
        </span>
        <div className="flex-1 h-px bg-dark-border" />
      </div>

      {/* Calendar card */}
      <div className="card overflow-hidden">
        {/* Month navigation */}
        <div className="flex items-center justify-between px-5 pt-5 pb-4">
          <button
            onClick={prevMonth}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-dark-hover text-text-muted hover:text-text-secondary transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
          </button>
          <p className="text-sm font-bold text-text-primary">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </p>
          <button
            onClick={nextMonth}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-dark-hover text-text-muted hover:text-text-secondary transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </button>
        </div>

        {/* Day labels */}
        <div className="grid grid-cols-7 px-4 pb-1">
          {DAY_LABELS.map((d) => (
            <div key={d} className="text-center text-[10px] font-semibold text-text-muted py-1">
              {d}
            </div>
          ))}
        </div>

        {/* Date grid */}
        <div className="grid grid-cols-7 px-4 pb-4 gap-y-1">
          {cells.map((day, idx) => {
            if (!day) return <div key={`e-${idx}`} />;

            const past = isPastDate(viewYear, viewMonth, day);
            const today = isTodayDate(viewYear, viewMonth, day);
            const isSelected = day === selectedDate;
            const daySchedules = schedulesForDay(day);
            const hasRide = daySchedules.some((s) => s.type === "ride");
            const hasFood = daySchedules.some((s) => s.type === "food");

            return (
              <button
                key={day}
                onClick={() => !past && setSelectedDate(isSelected ? 0 : day)}
                disabled={past}
                className={`relative flex flex-col items-center py-1.5 rounded-xl transition-all duration-150 ${
                  past
                    ? "opacity-30 cursor-not-allowed text-text-muted"
                    : isSelected
                    ? "bg-indigo-600 text-white"
                    : today
                    ? "bg-indigo-500/15 text-indigo-300"
                    : "hover:bg-dark-hover text-text-secondary"
                }`}
              >
                <span className={`text-[12px] font-semibold leading-none ${
                  past ? "text-text-muted" :
                  isSelected ? "text-white" :
                  today ? "text-indigo-300" :
                  "text-text-secondary"
                }`}>
                  {day}
                </span>
                {/* Dot indicators — only show for non-past days */}
                {!past && (hasRide || hasFood) && (
                  <div className="flex gap-0.5 mt-1">
                    {hasRide && (
                      <span className={`w-1 h-1 rounded-full ${isSelected ? "bg-blue-200" : "bg-blue-400"}`} />
                    )}
                    {hasFood && (
                      <span className={`w-1 h-1 rounded-full ${isSelected ? "bg-orange-200" : "bg-orange-400"}`} />
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 px-5 pb-4 border-t border-dark-border pt-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-400" />
            <span className="text-[10px] text-text-muted">Ride</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-orange-400" />
            <span className="text-[10px] text-text-muted">Food</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-indigo-500/40 border border-indigo-400/40" />
            <span className="text-[10px] text-text-muted">Today</span>
          </div>
          <div className="flex items-center gap-1.5 ml-auto">
            <span className="w-2 h-2 rounded-full bg-dark-border" />
            <span className="text-[10px] text-text-muted/50">Past</span>
          </div>
        </div>
      </div>

      {/* Selected day panel */}
      <AnimatePresence>
        {selectedDate > 0 && (
          <motion.div
            key={`${selectedDate}-${viewMonth}-${viewYear}`}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-3"
          >
            {/* Day header */}
            <div className="flex items-center gap-2 px-1">
              <div className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${selectedIsPast ? "bg-dark-surface border border-dark-border" : "bg-indigo-600"}`}>
                <span className={`text-[10px] font-bold ${selectedIsPast ? "text-text-muted" : "text-white"}`}>{selectedDate}</span>
              </div>
              <p className="text-[12px] font-semibold text-text-secondary">
                {new Date(viewYear, viewMonth, selectedDate).toLocaleDateString("en-US", {
                  weekday: "long", month: "long", day: "numeric",
                })}
              </p>
              {selectedIsPast && (
                <span className="ml-auto text-[10px] text-text-muted bg-dark-surface border border-dark-border px-2 py-0.5 rounded-full">
                  Past
                </span>
              )}
            </div>

            {selectedSchedules.length === 0 ? (
              <div className="card px-5 py-6 text-center">
                <p className="text-sm text-text-muted">No scenarios for this day.</p>
                <p className="text-[11px] text-text-muted/60 mt-1">Add one from the sidebar.</p>
              </div>
            ) : (
              selectedSchedules.map((s) => (
                <DayScheduleCard
                  key={s.id}
                  schedule={s}
                  date={selectedDate}
                  month={viewMonth}
                  year={viewYear}
                  isPast={selectedIsPast}
                />
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DayScheduleCard({
  schedule: s,
  date,
  month,
  year,
  isPast,
}: {
  schedule: Schedule;
  date: number;
  month: number;
  year: number;
  isPast: boolean;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const isFood = s.type === "food";

  const dateLabel = new Date(year, month, date).toLocaleDateString("en-US", {
    weekday: "long", month: "short", day: "numeric",
  });

  const confirmMessage = isFood
    ? `${s.origin_label} · ${s.dest_label} — ${dateLabel} at ${formatTime(s.hour, s.minute)}`
    : `Ride to ${s.dest_label} — ${dateLabel} at ${formatTime(s.hour, s.minute)}`;

  const accent = isFood
    ? { card: "card-food", iconBg: "bg-orange-500/10", badge: "bg-orange-500/10 border-orange-500/20 text-orange-400", btn: "btn-food" }
    : { card: "card-ride", iconBg: "bg-blue-500/10", badge: "bg-blue-500/10 border-blue-500/20 text-blue-400", btn: "btn-ride" };

  return (
    <div className={`${accent.card} overflow-hidden ${isPast ? "opacity-50" : ""}`}>
      {confirmed ? (
        <div className="p-6">
          <ConfirmedState
            title={isFood ? "Order placed!" : "Ride confirmed!"}
            message={confirmMessage}
            onDone={() => setConfirmed(false)}
          />
        </div>
      ) : (
        <>
          {/* Header */}
          <div className="px-5 pt-5 pb-4 flex items-start gap-4">
            <div className={`w-10 h-10 rounded-xl ${accent.iconBg} flex items-center justify-center flex-shrink-0`}>
              <span className="text-lg">{isFood ? "🍔" : "🚗"}</span>
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-semibold text-text-primary leading-none mb-1">{s.label}</h3>
              <p className="text-[12px] text-text-secondary font-medium mb-1.5">{formatTime(s.hour, s.minute)}</p>
              <div className="flex items-center gap-2 flex-wrap">
                {isFood ? (
                  <>
                    <span className="text-[12px] text-text-muted">{s.origin_label}</span>
                    <span className="text-text-muted/40">·</span>
                    <span className="text-[12px] text-text-muted">{s.dest_label}</span>
                  </>
                ) : (
                  <>
                    <span className="text-[12px] text-text-muted truncate max-w-[110px]">{s.origin_label}</span>
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-text-muted/40 flex-shrink-0">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/>
                    </svg>
                    <span className="text-[12px] text-text-muted truncate max-w-[110px]">{s.dest_label}</span>
                  </>
                )}
                <span className={`text-[10px] px-2 py-0.5 rounded-full border capitalize ${accent.badge}`}>
                  {s.ride_type}
                </span>
              </div>
            </div>
          </div>

          {/* Confirm footer */}
          <div className="px-5 pb-5 border-t border-dark-border pt-4">
            {isPast ? (
              <div className="flex items-center justify-center gap-2 py-2 text-[12px] text-text-muted">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                </svg>
                This date has passed — cannot book
              </div>
            ) : (
              <button
                onClick={() => setConfirmed(true)}
                className={`${accent.btn} w-full text-sm flex items-center justify-center gap-2`}
              >
                {isFood ? "Confirm order" : "Confirm ride"}
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 7h10M8 3l4 4-4 4" />
                </svg>
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
