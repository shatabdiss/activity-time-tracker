"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import {
  Clock,
  BookOpen,
  Briefcase,
  CookingPot,
  Sparkles,
  Plus,
  Tag,
  Play,
  Pause,
  Square,
  Trash2,
  CalendarDays,
} from "lucide-react";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  activityCategories,
  categoryFor,
  elapsedMilliseconds,
  formatTime,
  historyToCsv,
  readSnapshot,
  readTracker,
  saveTracker,
  sessionName,
  subscribeToTracker,
  summarizeToday,
} from "./tracker";
import SessionEditor from "./session-editor";

const icons = {
  Study: BookOpen,
  Work: Briefcase,
  Cooking: CookingPot,
  Cleaning: Sparkles,
  Organizing: CalendarDays,
  Other: Plus,
};

const serverSnapshot = () => null;
const dateFormat = { weekday: "short", month: "short", day: "numeric" };
const emptyHistoryRange = { startDate: "", endDate: "" };

export default function Home() {
  const [selected, setSelected] = useState("Study");
  const [description, setDescription] = useState("");
  const [now, setNow] = useState(null);
  const [storageError, setStorageError] = useState("");
  const [showEmptyExportMessage, setShowEmptyExportMessage] = useState(false);
  const [customActivityName, setCustomActivityName] = useState("");
  const [historyRange, setHistoryRange] = useState(emptyHistoryRange);
  const [editingSession, setEditingSession] = useState(null);
  const snapshot = useSyncExternalStore(subscribeToTracker, readSnapshot, serverSnapshot);
  const tracker = useMemo(() => readTracker(snapshot), [snapshot]);
  const { session, history, customActivities } = tracker;
  const { startDate, endDate } = historyRange;
  const hasHistoryFilter = Boolean(startDate || endDate);
  const { visibleHistory, invalidRange } = useMemo(() => {
    if (!hasHistoryFilter) return { visibleHistory: history, invalidRange: false };

    const start = startDate ? Date.parse(`${startDate}T00:00:00`) : -Infinity;
    const end = endDate ? new Date(`${endDate}T00:00:00`) : null;
    // Use the next local midnight so the end date includes the full day.
    if (end) end.setDate(end.getDate() + 1);
    const endExclusive = end ? end.setHours(0, 0, 0, 0) : Infinity;
    if (!(start < endExclusive)) return { visibleHistory: [], invalidRange: true };

    return {
      visibleHistory: history.filter(({ date }) => {
        const sessionStart = Date.parse(date);
        return sessionStart >= start && sessionStart < endExclusive;
      }),
      invalidRange: false,
    };
  }, [history, hasHistoryFilter, startDate, endDate]);

  let emptyHistoryMessage = "Completed sessions will appear here.";
  if (showEmptyExportMessage && history.length === 0) {
    emptyHistoryMessage = "There are no sessions to export yet. Complete a timer session and try again.";
  } else if (invalidRange) {
    emptyHistoryMessage = "Choose an end date on or after the start date.";
  } else if (hasHistoryFilter) {
    emptyHistoryMessage = "No sessions match these dates. Try a different range or clear the filter.";
  }

  useEffect(() => {
    const updateClock = () => setNow(Date.now());
    const frame = window.requestAnimationFrame(updateClock);
    const interval = window.setInterval(updateClock, session?.running ? 250 : 1000);
    window.addEventListener("focus", updateClock);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(interval);
      window.removeEventListener("focus", updateClock);
    };
  }, [session?.running]);

  const elapsed = session
    ? Math.floor(elapsedMilliseconds(session, now ?? session.startedAt) / 1000)
    : 0;
  const today = now === null ? null : new Date(now).setHours(0, 0, 0, 0);
  const summary = useMemo(
    () => today === null ? null : summarizeToday(history, session, elapsed, today),
    [history, session, elapsed, today]
  );
  const activityNames = [...new Set([...activityCategories, ...customActivities])]
    .filter((name) => name !== "Other");
  activityNames.push("Other");
  const activity = session?.activity ?? selected;
  const selectedActivity = activityNames.includes(activity) ? activity : categoryFor(activity);

  function persist(changes) {
    if (readSnapshot() !== snapshot) {
      setStorageError("The tracker changed in another tab. Try again.");
      return false;
    }

    try {
      saveTracker({ ...tracker, ...changes });
      setStorageError("");
      return true;
    } catch {
      setStorageError("TimeTrack couldn’t save to this browser. Check that local storage is available and try again.");
      return false;
    }
  }

  function startTimer() {
    if (session || snapshot === null) return;
    const time = Date.now();
    setNow(time);
    persist({
      session: {
        activity: selectedActivity,
        description: description.trim(),
        startedAt: time,
        elapsedMilliseconds: 0,
        running: true,
        startTime: new Date(time).toISOString(),
      },
    });
  }

  function pauseTimer() {
    if (!session?.running) return;
    const time = Date.now();
    setNow(time);
    persist({
      session: {
        ...session,
        elapsedMilliseconds: elapsedMilliseconds(session, time),
        running: false,
      },
    });
  }

  function resumeTimer() {
    if (!session || session.running) return;
    const time = Date.now();
    setNow(time);
    persist({ session: { ...session, startedAt: time, running: true } });
  }

  function stopTimer() {
    if (!session) return;
    const time = Date.now();
    const record = {
      id: session.startTime,
      activity: session.activity,
      description: session.description,
      duration: Math.floor(elapsedMilliseconds(session, time) / 1000),
      date: session.startTime,
      endTime: new Date(time).toISOString(),
    };

    if (persist({ history: [record, ...history], session: null })) {
      setNow(time);
      setSelected(selectedActivity);
      setDescription("");
    }
  }

  function deleteSession(item) {
    if (persist({ history: history.filter((record) => record !== item) }) && editingSession?.id === item.id) {
      setEditingSession(null);
    }
  }

  function saveSessionEdit(changes) {
    const current = history.find(({ id }) => id === editingSession.id);
    if (JSON.stringify(current) !== JSON.stringify(editingSession)) {
      return "This session changed in another tab. Cancel and reopen it to edit the latest version.";
    }
    if (!persist({ history: history.map((record) => record === current ? { ...record, ...changes } : record) })) {
      return "Your changes couldn’t be saved. Try again.";
    }
    setEditingSession(null);
  }

  function addCustomActivity(event) {
    event.preventDefault();
    const name = customActivityName.trim();
    if (!name || session || snapshot === null) return;

    const existing = activityNames.find((item) => item.toLowerCase() === name.toLowerCase());
    if (existing || persist({ customActivities: [...customActivities, name] })) {
      setSelected(existing ?? name);
      setCustomActivityName("");
    }
  }

  function deleteCustomActivity(name) {
    const updated = customActivities.filter((item) => item !== name);
    if (persist({ customActivities: updated }) && selected === name) {
      setSelected("Other");
    }
  }

  function exportCsv() {
    const { history: completed } = readTracker(readSnapshot());
    if (completed.length === 0) {
      setShowEmptyExportMessage(true);
      return;
    }

    setShowEmptyExportMessage(false);
    const file = new Blob(["\uFEFF", historyToCsv(completed)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "activity-history.csv";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const weeklyData = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));

    const dailySeconds = history
      .filter(
        (item) =>
          new Date(item.date).toDateString() === date.toDateString()
      )
      .reduce((sum, item) => sum + item.duration, 0);

    return {
      day: date.toLocaleDateString("en-US", { weekday: "short" }),
      hours: dailySeconds / 3600,
    };
  });

  return (
    <main className="min-h-screen bg-[#0b1120] text-slate-100 p-5 md:p-10">
      <div className="max-w-6xl mx-auto">

        {/* Header */}
        <header className="flex flex-wrap justify-between items-center gap-3 mb-10">
          <div>
            <h1 className="text-3xl font-bold text-teal-400">
              TimeTrack
            </h1>
            <p className="text-slate-400 mt-1">
              Make every hour count.
            </p>
          </div>

          {now !== null && (
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <CalendarDays size={18} aria-hidden="true" />
              {new Date(now).toLocaleDateString("en-US", dateFormat)}
            </div>
          )}
        </header>

        {storageError && (
          <p role="alert" className="mb-5 rounded-xl border border-rose-900 bg-rose-950/50 p-4 text-rose-200">
            {storageError}
          </p>
        )}

        {/* Today's Summary */}
        <section aria-label="Today’s summary" className="grid grid-cols-1 sm:grid-cols-2 gap-5 mb-8">
          <div className="bg-[#151f32] border border-slate-800 rounded-2xl p-5 sm:p-6">
            <Clock className="text-teal-400 mb-3" aria-hidden="true" />
            <h2 className="text-slate-400 text-sm">Total tracked today</h2>
            <p className="text-3xl font-bold mt-2 tabular-nums">{formatTime(summary?.seconds ?? 0)}</p>
          </div>

          <div className="bg-[#151f32] border border-slate-800 rounded-2xl p-5 sm:p-6">
            <BookOpen className="text-teal-400 mb-3" aria-hidden="true" />
            <h2 className="text-slate-400 text-sm">Time by activity today</h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3">
              {activityCategories.map((name) => (
                <div key={name} className="flex flex-wrap justify-between gap-x-2 text-sm">
                  <dt className="text-slate-300">{name}</dt>
                  <dd className="tabular-nums">{formatTime(summary?.totals.get(name) ?? 0)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Timer */}
        <section className="bg-[#151f32] border border-slate-800 rounded-2xl p-5 sm:p-7 mb-8">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-semibold">Current Session</h2>
            {session && (
              <span role="status" className="text-sm bg-teal-500/10 text-teal-300 px-3 py-1 rounded-full">
                {session.running ? "● Running" : "Paused"}
              </span>
            )}
          </div>

          <div className="text-center py-5">
            <p role="timer" className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-wider tabular-nums">
              {formatTime(elapsed)}
            </p>
            <p className="text-slate-400 mt-3 wrap-anywhere">
              {session
                ? `${session.activity}${session.description ? " · " + session.description : ""}`
                : `Selected activity: ${selectedActivity}`}
            </p>
          </div>

          {!session && (
            <>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={selectedActivity === "Other" ? "Enter a custom activity name (optional)" : "What are you working on? (Optional)"}
                aria-label={selectedActivity === "Other" ? "Custom activity name (optional)" : "Session description (optional)"}
                maxLength={60}
                className="w-full bg-[#0b1120] border border-slate-700 rounded-xl p-3 mb-4 outline-none focus:border-teal-400"
              />
              <button
                onClick={startTimer}
                disabled={snapshot === null}
                className="w-full bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold py-3 rounded-xl flex justify-center items-center gap-2"
              >
                <Play size={18} /> Start Timer
              </button>
            </>
          )}

          {session && (
            <div className="flex gap-3">
              {session.running ? (
                <button
                  onClick={pauseTimer}
                  className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 px-2 py-3 rounded-xl flex items-center justify-center gap-2 font-semibold"
                >
                  <Pause size={18} /> Pause
                </button>
              ) : (
                <button
                  onClick={resumeTimer}
                  className="flex-1 bg-teal-500 hover:bg-teal-400 text-slate-950 px-2 py-3 rounded-xl flex items-center justify-center gap-2 font-semibold"
                >
                  <Play size={18} /> Resume
                </button>
              )}

              <button
                onClick={stopTimer}
                className="flex-1 bg-rose-500 hover:bg-rose-400 text-slate-950 px-2 py-3 rounded-xl flex items-center justify-center gap-2 font-semibold"
              >
                <Square size={16} /> Stop & Save
              </button>
            </div>
          )}
        </section>

        {/* Activities */}
        <section className="bg-[#151f32] border border-slate-800 rounded-2xl p-5 sm:p-6 mb-8">
          <h2 className="text-xl font-semibold mb-5">Choose Activity</h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {activityNames.map((name) => {
              const isCustom = !activityCategories.includes(name);
              const Icon = isCustom ? Tag : icons[name];
              return (
                <div key={name} className="relative min-w-0">
                  <button
                    type="button"
                    disabled={!!session || snapshot === null}
                    aria-pressed={selectedActivity === name}
                    onClick={() => setSelected(name)}
                    className={`w-full h-full p-4 rounded-xl border flex flex-col items-center gap-3 transition ${
                      selectedActivity === name
                        ? "border-teal-400 bg-teal-500/10 text-teal-400"
                        : "border-slate-700 bg-[#0b1120] hover:border-teal-400"
                    }`}
                  >
                    <Icon size={23} aria-hidden="true" />
                    <span className="text-sm wrap-anywhere max-w-full">{name}</span>
                  </button>
                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => deleteCustomActivity(name)}
                      aria-label={`Delete custom activity ${name}`}
                      title="Delete custom activity"
                      className="absolute top-1 right-1 rounded-lg p-2 text-slate-400 hover:bg-rose-400/10 hover:text-rose-400"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={addCustomActivity} className="flex gap-2 mt-5">
            <input
              value={customActivityName}
              onChange={(event) => setCustomActivityName(event.target.value)}
              placeholder="Add a custom activity…"
              aria-label="Add custom activity"
              maxLength={60}
              disabled={!!session || snapshot === null}
              className="flex-1 min-w-0 bg-[#0b1120] border border-slate-700 rounded-xl p-3 outline-none focus:border-teal-400"
            />
            <button
              type="submit"
              disabled={!!session || snapshot === null || !customActivityName.trim()}
              className="bg-teal-500 hover:bg-teal-400 text-slate-950 px-4 rounded-xl font-semibold"
            >
              Add
            </button>
          </form>
        </section>

        {/* Weekly Summary */}
        <section className="bg-[#151f32] border border-slate-800 rounded-2xl p-6 mb-8">

          <h2 className="text-xl font-semibold mb-2">
            Weekly Activity Summary
          </h2>

          <p className="text-sm text-slate-400 mb-6">
            Your tracked hours over the last 7 days
          </p>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData}>

                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />

                <XAxis
                  dataKey="day"
                  stroke="#94a3b8"
                />

                <YAxis
                  stroke="#94a3b8"
                  label={{
                    value: "Hours",
                    angle: -90,
                    position: "insideLeft",
                    fill: "#94a3b8",
                  }}
                />

                <Tooltip
                  contentStyle={{
                    backgroundColor: "#151f32",
                    border: "1px solid #334155",
                    borderRadius: "10px",
                  }}
                  formatter={(value) => [`${Number(value.toFixed(2))} hours`, "Tracked"]}
                />

                <Bar
                  dataKey="hours"
                  fill="#2dd4bf"
                  radius={[6, 6, 0, 0]}
                />

              </BarChart>
            </ResponsiveContainer>
          </div>

        </section>

        {/* History */}
        <section className="bg-[#151f32] border border-slate-800 rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-5">
            <h2 className="text-xl font-semibold">Activity History</h2>
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-400">
                {hasHistoryFilter
                  ? `${visibleHistory.length} of ${history.length} sessions`
                  : `${history.length} ${history.length === 1 ? "session" : "sessions"}`}
              </span>
              <button
                type="button"
                onClick={exportCsv}
                disabled={snapshot === null}
                className="rounded-xl border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm font-semibold text-teal-400 hover:border-teal-400"
              >
                Export CSV
              </button>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-1 items-end gap-3 sm:grid-cols-[auto_auto_1fr]">
            <label className="flex flex-col gap-2 text-sm text-slate-300">
              Start Date
              <input
                type="date"
                value={startDate}
                onChange={(event) => {
                  const startDate = event.target.value;
                  setHistoryRange((range) => ({ ...range, startDate }));
                }}
                className="min-w-0 rounded-xl border border-slate-700 bg-[#0b1120] px-3 py-2 text-slate-100 scheme-dark"
              />
            </label>
            <label className="flex flex-col gap-2 text-sm text-slate-300">
              End Date
              <input
                type="date"
                value={endDate}
                onChange={(event) => {
                  const endDate = event.target.value;
                  setHistoryRange((range) => ({ ...range, endDate }));
                }}
                aria-invalid={invalidRange}
                className="min-w-0 rounded-xl border border-slate-700 bg-[#0b1120] px-3 py-2 text-slate-100 scheme-dark"
              />
            </label>
            <button
              type="button"
              onClick={() => setHistoryRange(emptyHistoryRange)}
              disabled={!hasHistoryFilter}
              className="justify-self-start rounded-xl border border-slate-700 bg-[#0b1120] px-3 py-2 text-sm font-semibold text-teal-400 hover:border-teal-400"
            >
              Clear Filter
            </button>
          </div>

          {visibleHistory.length === 0 ? (
            <p role="status" className="text-center text-slate-400 py-8">
              {emptyHistoryMessage}
            </p>
          ) : (
            <ul className="space-y-3">
              {visibleHistory.map((item) => {
                const name = sessionName(item);
                const isEditing = editingSession?.id === item.id;
                return (
                  <li key={item.id} className="rounded-xl bg-[#0b1120] p-4">
                    <div className="flex justify-between items-center gap-3">
                      <div className="min-w-0">
                        <h3 className="font-medium wrap-anywhere">{name}</h3>
                        {item.description && item.description !== name && (
                          <p className="text-sm text-slate-300 wrap-anywhere">{item.description}</p>
                        )}
                        <time dateTime={item.date} className="block text-sm text-slate-400 mt-1">
                          {new Date(item.date).toLocaleString("en-US", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                        <span className="text-sm font-semibold text-teal-400 tabular-nums">
                          {formatTime(item.duration)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingSession(isEditing ? null : item)}
                          aria-label={`Edit ${name} session`}
                          aria-expanded={isEditing}
                          className="rounded-lg px-2 py-2 text-sm text-teal-400 hover:bg-teal-400/10"
                        >
                          Edit
                        </button>
                        {categoryFor(item.activity) === "Other" && (
                          <button
                            type="button"
                            onClick={() => deleteSession(item)}
                            aria-label={`Delete ${name} session`}
                            title="Delete session"
                            className="rounded-lg p-2 text-slate-400 hover:bg-rose-400/10 hover:text-rose-400"
                          >
                            <Trash2 size={17} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                    {isEditing && (
                      <SessionEditor
                        record={editingSession}
                        onSave={saveSessionEdit}
                        onCancel={() => setEditingSession(null)}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <footer className="text-center text-slate-400 text-sm mt-8">
          TimeTrack · Track your time, improve your day.
        </footer>

      </div>
    </main>
  );
}
