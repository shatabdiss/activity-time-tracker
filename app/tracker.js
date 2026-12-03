const storageKey = "timeTrack";
const changeEvent = "timetrackchange";

export const activityCategories = ["Study", "Work", "Cooking", "Cleaning", "Organizing", "Other"];

export function categoryFor(activity) {
  return activityCategories.includes(activity) ? activity : "Other";
}

export function sessionCategory(record) {
  return categoryFor(record.category ?? record.activity);
}

export function sessionName(record) {
  return !record.category && record.activity === "Other" && record.description
    ? record.description
    : record.activity;
}

export function sessionEndTimestamp(record) {
  const storedEnd = Date.parse(record.endTime);
  if (Number.isFinite(storedEnd)) return storedEnd;

  // The original tracker assigned Date.now() as the session ID when it stopped.
  const legacyEnd = new Date(typeof record.id === "number" ? record.id : NaN).getTime();
  return legacyEnd >= Date.parse(record.date) + record.duration * 1000 ? legacyEnd : null;
}

function parseStorage(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function readSnapshot() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) return saved;

    // Read sessions saved by the original tracker until the next write.
    return JSON.stringify({
      history: parseStorage(localStorage.getItem("activityHistory")),
      session: parseStorage(localStorage.getItem("activeSession")),
    });
  } catch {
    return "{}";
  }
}

export function subscribeToTracker(onChange) {
  function handleStorage(event) {
    if (event.key === null || event.key === storageKey) onChange();
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(changeEvent, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(changeEvent, onChange);
  };
}

export function readTracker(snapshot) {
  const saved = parseStorage(snapshot);
  const session = saved?.session;
  const validSession =
    typeof session?.activity === "string" &&
    (session.description == null || typeof session.description === "string") &&
    Number.isFinite(Date.parse(session.startTime)) &&
    (!session.running || Number.isFinite(session.startedAt));

  return {
    session: validSession ? session : null,
    history: Array.isArray(saved?.history)
      ? saved.history.filter((record) =>
          (typeof record?.id === "number" || typeof record?.id === "string") &&
          typeof record?.activity === "string" &&
          (record.description == null || typeof record.description === "string") &&
          Number.isFinite(record.duration) &&
          record.duration >= 0 &&
          Number.isFinite(Date.parse(record.date))
        )
      : [],
    customActivities: Array.isArray(saved?.customActivities)
      ? saved.customActivities.filter((name) => typeof name === "string" && name.trim())
      : [],
  };
}

export function saveTracker(tracker) {
  localStorage.setItem(storageKey, JSON.stringify(tracker));
  window.dispatchEvent(new Event(changeEvent));
}

export function elapsedMilliseconds(session, now) {
  const stored = session.elapsedMilliseconds ?? session.elapsedBefore * 1000;
  const before = Number.isFinite(stored) && stored >= 0 ? stored : 0;
  return session.running ? before + Math.max(0, now - session.startedAt) : before;
}

export function formatTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const wholeSeconds = Math.floor(seconds % 60);

  return [hours, minutes, wholeSeconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function csvField(value) {
  const text = String(value ?? "");
  // Keep spreadsheet apps from evaluating user-entered text as a formula.
  const safeText = /^(?:[\t\r\n]|\s*[=+@-])/.test(text) ? "'" + text : text;
  return '"' + safeText.replaceAll('"', '""') + '"';
}

export function historyToCsv(history) {
  const header = "Activity Name,Category,Description,Start Time,End Time,Duration";
  const rows = history.map((record) => {
    const end = sessionEndTimestamp(record);

    return [
      sessionName(record),
      sessionCategory(record),
      record.description,
      new Date(record.date).toISOString(),
      end === null ? "" : new Date(end).toISOString(),
      formatTime(record.duration),
    ].map(csvField).join(",");
  });

  return [header, ...rows].join("\r\n") + "\r\n";
}

export function summarizeToday(history, session, elapsed, today) {
  const tracked = session
    ? [...history, { activity: session.activity, date: session.startTime, duration: elapsed }]
    : history;

  const end = new Date(today);
  end.setDate(end.getDate() + 1);
  const tomorrow = end.getTime();
  const totals = new Map(activityCategories.map((category) => [category, 0]));
  let seconds = 0;

  for (const record of tracked) {
    const { date, duration } = record;
    const time = Date.parse(date);
    if (time >= today && time < tomorrow) {
      const category = sessionCategory(record);
      totals.set(category, totals.get(category) + duration);
      seconds += duration;
    }
  }

  return { seconds, totals };
}
