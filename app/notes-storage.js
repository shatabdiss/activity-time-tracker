export const categories = [
  "Motivation",
  "Life Lessons",
  "Personal Growth",
  "Study & Learning",
  "Career",
  "Relationships",
  "Other",
];
export const notesStorageKey = "timeTrackThoughts";
const notesChanged = "timetrackthoughtschange";

export function readNotesSnapshot() {
  try {
    return localStorage.getItem(notesStorageKey) ?? "[]";
  } catch {
    return "[]";
  }
}

export function subscribeToNotes(onChange) {
  function handleStorage(event) {
    if (event.key === notesStorageKey || event.key === null) onChange();
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(notesChanged, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(notesChanged, onChange);
  };
}

export function isNote(note) {
  return typeof note?.id === "string" &&
    typeof note.quote === "string" &&
    typeof note.author === "string" &&
    typeof note.reflection === "string" &&
    categories.includes(note.category) &&
    Number.isFinite(Date.parse(note.createdAt));
}

export function parseNotes(snapshot) {
  try {
    const notes = JSON.parse(snapshot);
    return Array.isArray(notes) ? notes.filter(isNote) : [];
  } catch {
    return [];
  }
}

export function notifyNotesChanged() {
  window.dispatchEvent(new Event(notesChanged));
}
