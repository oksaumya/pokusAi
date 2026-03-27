"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const RIDE_TYPES = ["cab", "auto", "moto"];
const FOOD_PLATFORMS = ["swiggy", "zomato"];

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

type BookingType = "ride" | "food";

interface FormState {
  label: string;
  bookingType: BookingType;
  day_of_week: number;
  hour: string;
  minute: string;
  // ride fields
  origin_label: string;
  dest_label: string;
  ride_type: string;
  // food fields
  restaurant: string;
  cuisine: string;
  platform: string;
}

const DEFAULT_FORM: FormState = {
  label: "",
  bookingType: "ride",
  day_of_week: new Date().getDay(),
  hour: "09",
  minute: "00",
  origin_label: "",
  dest_label: "",
  ride_type: "cab",
  restaurant: "",
  cuisine: "",
  platform: "swiggy",
};

// Step 1: ask ride or food. Step 2: fill details.
type FormStep = "pick-type" | "details";

export default function ManualSchedulePanel() {
  const [open, setOpen] = useState(false);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [formStep, setFormStep] = useState<FormStep>("pick-type");
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchSchedules = useCallback(async () => {
    try {
      const res = await fetch("/api/schedules");
      const data = await res.json();
      setSchedules(data.schedules ?? []);
    } catch {
      // silently fail
    }
  }, []);

  useEffect(() => {
    if (open) fetchSchedules();
  }, [open, fetchSchedules]);

  function openForm() {
    setForm(DEFAULT_FORM);
    setFormStep("pick-type");
    setError(null);
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setForm(DEFAULT_FORM);
    setError(null);
  }

  async function handleCreate() {
    const hourNum = parseInt(form.hour, 10);
    const minuteNum = parseInt(form.minute, 10);

    if (!form.label.trim()) return setError("Name is required");
    if (isNaN(hourNum) || hourNum < 0 || hourNum > 23) return setError("Invalid hour (0–23)");
    if (isNaN(minuteNum) || minuteNum < 0 || minuteNum > 59) return setError("Invalid minute (0–59)");

    if (form.bookingType === "ride") {
      if (!form.origin_label.trim()) return setError("From is required");
      if (!form.dest_label.trim()) return setError("To is required");
    } else {
      if (!form.restaurant.trim()) return setError("Restaurant is required");
      if (!form.cuisine.trim()) return setError("Cuisine/items is required");
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: form.label,
          type: form.bookingType,
          day_of_week: form.day_of_week,
          hour: hourNum,
          minute: minuteNum,
          origin_label: form.bookingType === "ride" ? form.origin_label : form.restaurant,
          dest_label: form.bookingType === "ride" ? form.dest_label : form.cuisine,
          ride_type: form.bookingType === "ride" ? form.ride_type : form.platform,
        }),
      });
      const data = await res.json();
      if (!data.success) return setError(data.error ?? "Failed to save");
      cancelForm();
      await fetchSchedules();
      window.dispatchEvent(new CustomEvent("pokus:schedules-changed"));
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    try {
      await fetch(`/api/schedules?id=${id}`, { method: "DELETE" });
      setSchedules((s) => s.filter((x) => x.id !== id));
      window.dispatchEvent(new CustomEvent("pokus:schedules-changed"));
    } catch {
      // ignore
    }
  }

  async function handleToggle(id: number, current: number) {
    const enabled = current === 0;
    try {
      await fetch("/api/schedules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, enabled }),
      });
      setSchedules((s) =>
        s.map((x) => (x.id === id ? { ...x, enabled: enabled ? 1 : 0 } : x))
      );
      window.dispatchEvent(new CustomEvent("pokus:schedules-changed"));
    } catch {
      // ignore
    }
  }

  const pad = (n: string | number) => String(n).padStart(2, "0");

  return (
    <div className="pt-3">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-muted px-1">
        Schedules
      </span>

      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full mt-2 flex items-center gap-3 px-3.5 py-3 rounded-xl border border-sidebar-border bg-sidebar-surface text-sidebar-text hover:text-indigo-400 hover:bg-sidebar-hover hover:border-indigo-500/20 transition-all duration-200 group"
      >
        <span className="text-sidebar-muted group-hover:text-indigo-400 transition-colors">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
            <line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/>
            <line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
        </span>
        <div className="text-left flex-1">
          <p className="text-xs font-semibold leading-none">Manual scenarios</p>
          <p className="text-[10px] text-sidebar-muted mt-1 leading-none">
            {schedules.length > 0
              ? `${schedules.length} schedule${schedules.length !== 1 ? "s" : ""}`
              : "Book ride or food on schedule"}
          </p>
        </div>
        <svg
          width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          className={`text-sidebar-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          <polyline points="6 9 12 15 18 9"/>
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mt-2 space-y-2">
              {/* Empty state */}
              {schedules.length === 0 && !showForm && (
                <p className="text-[11px] text-sidebar-muted px-1 py-1">
                  No schedules yet. Add one to boost suggestions at specific times.
                </p>
              )}

              {/* Schedule list */}
              {schedules.map((s) => (
                <ScheduleCard
                  key={s.id}
                  schedule={s}
                  pad={pad}
                  onToggle={handleToggle}
                  onDelete={handleDelete}
                />
              ))}

              {/* Form */}
              <AnimatePresence>
                {showForm && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.15 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-xl border border-indigo-500/30 bg-indigo-950/10 px-3 pt-3 pb-3">
                      {/* Step 1: pick type */}
                      {formStep === "pick-type" && (
                        <div className="space-y-3">
                          <p className="text-[12px] font-semibold text-sidebar-bright text-center">
                            What do you want to schedule?
                          </p>
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              onClick={() => {
                                setForm((f) => ({ ...f, bookingType: "ride" }));
                                setFormStep("details");
                              }}
                              className="flex flex-col items-center gap-2 py-4 rounded-xl border border-blue-500/30 bg-blue-950/20 hover:bg-blue-950/40 hover:border-blue-400/50 transition-all group"
                            >
                              <span className="text-2xl">🚗</span>
                              <span className="text-[11px] font-semibold text-blue-300">Ride</span>
                              <span className="text-[9px] text-sidebar-muted text-center leading-tight px-1">Cab, auto, or moto</span>
                            </button>
                            <button
                              onClick={() => {
                                setForm((f) => ({ ...f, bookingType: "food" }));
                                setFormStep("details");
                              }}
                              className="flex flex-col items-center gap-2 py-4 rounded-xl border border-orange-500/30 bg-orange-950/20 hover:bg-orange-950/40 hover:border-orange-400/50 transition-all group"
                            >
                              <span className="text-2xl">🍔</span>
                              <span className="text-[11px] font-semibold text-orange-300">Food</span>
                              <span className="text-[9px] text-sidebar-muted text-center leading-tight px-1">Swiggy or Zomato</span>
                            </button>
                          </div>
                          <button
                            onClick={cancelForm}
                            className="w-full py-1.5 text-[11px] rounded-lg text-sidebar-muted hover:text-sidebar-bright transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {/* Step 2: fill details */}
                      {formStep === "details" && (
                        <div className="space-y-2.5">
                          {/* Header */}
                          <div className="flex items-center gap-2 mb-1">
                            <button
                              onClick={() => setFormStep("pick-type")}
                              className="text-sidebar-muted hover:text-sidebar-bright transition-colors"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
                            </button>
                            <span className={`text-[11px] font-semibold ${form.bookingType === "ride" ? "text-blue-300" : "text-orange-300"}`}>
                              {form.bookingType === "ride" ? "🚗 Ride schedule" : "🍔 Food schedule"}
                            </span>
                          </div>

                          {/* Name */}
                          <div>
                            <label className="text-[10px] text-sidebar-muted block mb-1">Name</label>
                            <input
                              type="text"
                              placeholder={form.bookingType === "ride" ? "e.g. Morning commute" : "e.g. Friday dinner"}
                              value={form.label}
                              onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                              className="w-full bg-sidebar-bg border border-sidebar-border rounded-lg px-2.5 py-1.5 text-[11px] text-sidebar-bright placeholder-sidebar-muted focus:outline-none focus:border-indigo-500/50 transition-colors"
                            />
                          </div>

                          {/* Day */}
                          <div>
                            <label className="text-[10px] text-sidebar-muted block mb-1">Day</label>
                            <div className="flex gap-1 flex-wrap">
                              {DAYS.map((d, i) => (
                                <button
                                  key={i}
                                  onClick={() => setForm((f) => ({ ...f, day_of_week: i }))}
                                  className={`text-[10px] px-2 py-1 rounded-lg border transition-all ${
                                    form.day_of_week === i
                                      ? "border-indigo-500/50 bg-indigo-950/40 text-indigo-300"
                                      : "border-sidebar-border text-sidebar-muted hover:text-sidebar-bright"
                                  }`}
                                >
                                  {d}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Time */}
                          <div>
                            <label className="text-[10px] text-sidebar-muted block mb-1">Time</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={0} max={23}
                                placeholder="HH"
                                value={form.hour}
                                onChange={(e) => setForm((f) => ({ ...f, hour: e.target.value }))}
                                className="w-16 bg-sidebar-bg border border-sidebar-border rounded-lg px-2.5 py-1.5 text-[11px] text-sidebar-bright placeholder-sidebar-muted text-center focus:outline-none focus:border-indigo-500/50 transition-colors"
                              />
                              <span className="text-sidebar-muted text-sm font-bold">:</span>
                              <input
                                type="number"
                                min={0} max={59}
                                placeholder="MM"
                                value={form.minute}
                                onChange={(e) => setForm((f) => ({ ...f, minute: e.target.value }))}
                                className="w-16 bg-sidebar-bg border border-sidebar-border rounded-lg px-2.5 py-1.5 text-[11px] text-sidebar-bright placeholder-sidebar-muted text-center focus:outline-none focus:border-indigo-500/50 transition-colors"
                              />
                            </div>
                          </div>

                          {/* Ride-specific fields */}
                          {form.bookingType === "ride" && (
                            <>
                              <div>
                                <label className="text-[10px] text-sidebar-muted block mb-1">From</label>
                                <input
                                  type="text"
                                  placeholder="e.g. Home, Koramangala"
                                  value={form.origin_label}
                                  onChange={(e) => setForm((f) => ({ ...f, origin_label: e.target.value }))}
                                  className="w-full bg-sidebar-bg border border-sidebar-border rounded-lg px-2.5 py-1.5 text-[11px] text-sidebar-bright placeholder-sidebar-muted focus:outline-none focus:border-indigo-500/50 transition-colors"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sidebar-muted block mb-1">To</label>
                                <input
                                  type="text"
                                  placeholder="e.g. Office, Indiranagar"
                                  value={form.dest_label}
                                  onChange={(e) => setForm((f) => ({ ...f, dest_label: e.target.value }))}
                                  className="w-full bg-sidebar-bg border border-sidebar-border rounded-lg px-2.5 py-1.5 text-[11px] text-sidebar-bright placeholder-sidebar-muted focus:outline-none focus:border-indigo-500/50 transition-colors"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sidebar-muted block mb-1">Ride type</label>
                                <div className="flex gap-1.5">
                                  {RIDE_TYPES.map((rt) => (
                                    <button
                                      key={rt}
                                      onClick={() => setForm((f) => ({ ...f, ride_type: rt }))}
                                      className={`text-[10px] px-2.5 py-1 rounded-lg border capitalize transition-all ${
                                        form.ride_type === rt
                                          ? "border-blue-500/50 bg-blue-950/30 text-blue-300"
                                          : "border-sidebar-border text-sidebar-muted hover:text-sidebar-bright"
                                      }`}
                                    >
                                      {rt}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </>
                          )}

                          {/* Food-specific fields */}
                          {form.bookingType === "food" && (
                            <>
                              <div>
                                <label className="text-[10px] text-sidebar-muted block mb-1">Restaurant</label>
                                <input
                                  type="text"
                                  placeholder="e.g. Burger King, any pizza"
                                  value={form.restaurant}
                                  onChange={(e) => setForm((f) => ({ ...f, restaurant: e.target.value }))}
                                  className="w-full bg-sidebar-bg border border-sidebar-border rounded-lg px-2.5 py-1.5 text-[11px] text-sidebar-bright placeholder-sidebar-muted focus:outline-none focus:border-orange-500/50 transition-colors"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sidebar-muted block mb-1">Cuisine / items</label>
                                <input
                                  type="text"
                                  placeholder="e.g. Biryani, North Indian"
                                  value={form.cuisine}
                                  onChange={(e) => setForm((f) => ({ ...f, cuisine: e.target.value }))}
                                  className="w-full bg-sidebar-bg border border-sidebar-border rounded-lg px-2.5 py-1.5 text-[11px] text-sidebar-bright placeholder-sidebar-muted focus:outline-none focus:border-orange-500/50 transition-colors"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] text-sidebar-muted block mb-1">Platform</label>
                                <div className="flex gap-1.5">
                                  {FOOD_PLATFORMS.map((p) => (
                                    <button
                                      key={p}
                                      onClick={() => setForm((f) => ({ ...f, platform: p }))}
                                      className={`text-[10px] px-2.5 py-1 rounded-lg border capitalize transition-all ${
                                        form.platform === p
                                          ? "border-orange-500/50 bg-orange-950/30 text-orange-300"
                                          : "border-sidebar-border text-sidebar-muted hover:text-sidebar-bright"
                                      }`}
                                    >
                                      {p}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </>
                          )}

                          {/* Error */}
                          {error && (
                            <p className="text-[10px] text-red-400">{error}</p>
                          )}

                          {/* Actions */}
                          <div className="flex gap-2 pt-0.5">
                            <button
                              onClick={handleCreate}
                              disabled={saving}
                              className={`flex-1 text-[11px] font-semibold py-2 rounded-lg text-white transition-colors disabled:opacity-40 ${
                                form.bookingType === "ride"
                                  ? "bg-blue-600 hover:bg-blue-500"
                                  : "bg-orange-600 hover:bg-orange-500"
                              }`}
                            >
                              {saving ? "Saving..." : "Save schedule"}
                            </button>
                            <button
                              onClick={cancelForm}
                              className="px-3 py-2 text-[11px] rounded-lg border border-sidebar-border text-sidebar-muted hover:text-sidebar-bright transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Add button */}
              {!showForm && (
                <button
                  onClick={openForm}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-sidebar-border text-sidebar-muted text-[11px] hover:border-indigo-500/40 hover:text-indigo-400 transition-all"
                >
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <line x1="12" y1="5" x2="12" y2="19"/>
                    <line x1="5" y1="12" x2="19" y2="12"/>
                  </svg>
                  Add schedule
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ScheduleCard({
  schedule: s,
  pad,
  onToggle,
  onDelete,
}: {
  schedule: Schedule;
  pad: (n: string | number) => string;
  onToggle: (id: number, enabled: number) => void;
  onDelete: (id: number) => void;
}) {
  const isFood = s.type === "food";
  const accent = isFood
    ? { border: "border-orange-500/20", badge: "bg-orange-950/50 text-orange-400 border-orange-500/20" }
    : { border: "border-blue-500/20", badge: "bg-blue-950/50 text-blue-400 border-blue-500/20" };

  return (
    <div
      className={`rounded-xl border bg-sidebar-surface px-3 py-2.5 transition-all ${
        s.enabled ? accent.border : "border-sidebar-border opacity-50"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span>{isFood ? "🍔" : "🚗"}</span>
            <p className="text-[11px] font-semibold text-sidebar-bright truncate">{s.label}</p>
          </div>
          <p className="text-[10px] text-sidebar-muted">
            {DAYS[s.day_of_week]} · {pad(s.hour)}:{pad(s.minute)}
          </p>
          <p className="text-[10px] text-sidebar-muted truncate">
            {isFood
              ? `${s.origin_label} · ${s.dest_label}`
              : `${s.origin_label} → ${s.dest_label}`}
          </p>
          <span className={`inline-block mt-1 text-[9px] font-medium px-1.5 py-0.5 rounded border ${accent.badge}`}>
            {s.ride_type}
          </span>
        </div>
        <div className="flex flex-col gap-1 flex-shrink-0">
          <button
            onClick={() => onToggle(s.id, s.enabled)}
            title={s.enabled ? "Disable" : "Enable"}
            className="p-1 rounded-lg hover:bg-sidebar-hover transition-colors text-sidebar-muted hover:text-sidebar-bright"
          >
            {s.enabled ? (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M18.36 6.64a9 9 0 1 1-12.73 0"/>
                <line x1="12" y1="2" x2="12" y2="12"/>
              </svg>
            ) : (
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="12" r="10"/>
              </svg>
            )}
          </button>
          <button
            onClick={() => onDelete(s.id)}
            title="Delete"
            className="p-1 rounded-lg hover:bg-red-950/30 transition-colors text-sidebar-muted hover:text-red-400"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14H6L5 6"/>
              <path d="M10 11v6M14 11v6"/>
              <path d="M9 6V4h6v2"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
