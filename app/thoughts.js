import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Quote, Star, Trash2 } from "lucide-react";

const categories = [
  "Motivation",
  "Life Lessons",
  "Personal Growth",
  "Study & Learning",
  "Career",
  "Relationships",
  "Other",
];
const emptyDraft = { quote: "", author: "", reflection: "", category: "Other" };
const storageKey = "timeTrackThoughts";
const notesChanged = "timetrackthoughtschange";
const dateFormat = { year: "numeric", month: "short", day: "numeric" };
const fieldStyle = "dashboard-field min-w-0 w-full px-3 py-2";
const labelStyle = "flex min-w-0 flex-col gap-2 text-sm text-slate-300";

function readSnapshot() {
  try {
    return localStorage.getItem(storageKey) ?? "[]";
  } catch {
    return "[]";
  }
}

function serverSnapshot() {
  return null;
}

function subscribe(onChange) {
  function handleStorage(event) {
    if (event.key === storageKey || event.key === null) onChange();
  }

  window.addEventListener("storage", handleStorage);
  window.addEventListener(notesChanged, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(notesChanged, onChange);
  };
}

function parseNotes(snapshot) {
  try {
    const notes = JSON.parse(snapshot);
    return Array.isArray(notes) ? notes.filter((note) =>
      typeof note?.id === "string" &&
      typeof note.quote === "string" &&
      typeof note.author === "string" &&
      typeof note.reflection === "string" &&
      categories.includes(note.category) &&
      Number.isFinite(Date.parse(note.createdAt))
    ) : [];
  } catch {
    return [];
  }
}

export default function Thoughts() {
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [error, setError] = useState("");
  const quoteInput = useRef(null);
  const snapshot = useSyncExternalStore(subscribe, readSnapshot, serverSnapshot);
  const notes = useMemo(() => parseNotes(snapshot), [snapshot]);
  const keyword = query.trim().toLowerCase();
  const visibleNotes = notes.filter((note) =>
    (!categoryFilter || note.category === categoryFilter) &&
    [note.quote, note.author, note.reflection, note.category].some((field) => field.toLowerCase().includes(keyword))
  );

  function updateNotes(update) {
    try {
      const current = parseNotes(localStorage.getItem(storageKey));
      const updated = update(current);
      if (!updated) {
        setError("This note was removed in another tab.");
        return false;
      }
      localStorage.setItem(storageKey, JSON.stringify(updated));
      window.dispatchEvent(new Event(notesChanged));
      setError("");
      return true;
    } catch {
      setError("TimeTrack couldn’t save your notes. Check that browser storage is available and try again.");
      return false;
    }
  }

  function updateField(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setError("");
  }

  function resetForm() {
    setDraft(emptyDraft);
    setEditingId(null);
    setError("");
  }

  function saveNote(event) {
    event.preventDefault();
    const quote = draft.quote.trim();
    if (!quote) {
      setError("Enter a quote or thought first.");
      quoteInput.current?.focus();
      return;
    }

    const fields = {
      quote,
      author: draft.author.trim(),
      reflection: draft.reflection.trim(),
      category: draft.category,
    };

    if (editingId !== null) {
      const saved = updateNotes((current) => current.some((note) => note.id === editingId)
        ? current.map((note) => note.id === editingId ? { ...note, ...fields } : note)
        : null);
      if (saved) resetForm();
      return;
    }

    const note = {
      ...fields,
      id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      favourite: false,
    };
    if (updateNotes((current) => [note, ...current])) resetForm();
  }

  function editNote(note) {
    setEditingId(note.id);
    setDraft({ quote: note.quote, author: note.author, reflection: note.reflection, category: note.category });
    setError("");
    quoteInput.current?.focus();
  }

  function deleteNote(id) {
    const saved = updateNotes((current) => current.filter((note) => note.id !== id));
    if (saved && editingId === id) resetForm();
  }

  function toggleFavourite(id) {
    updateNotes((current) => current.map((note) =>
      note.id === id ? { ...note, favourite: !note.favourite } : note
    ));
  }

  return (
    <section id="thoughts" aria-labelledby="thoughts-title" className="dashboard-panel mt-5 scroll-mt-5 p-4 sm:p-6">
      <h2 id="thoughts-title" className="mb-4 flex items-center gap-3 text-lg font-semibold">
        <span className="dashboard-heading-icon"><Quote size={18} aria-hidden="true" /></span>
        Thoughts &amp; Inspiration
      </h2>

      {error && <p role="alert" className="mb-5 rounded-xl border border-rose-900 bg-rose-950/50 p-3 text-sm text-rose-200">{error}</p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
        <form onSubmit={saveNote} className="dashboard-inset space-y-4 rounded-xl p-4">
          <h3 className="font-semibold">{editingId === null ? "Add a note" : "Edit note"}</h3>
          <label className={labelStyle}>
            Quote or thought
            <textarea ref={quoteInput} name="quote" rows={3} value={draft.quote} onChange={updateField} required className={fieldStyle} />
          </label>
          <label className={labelStyle}>
            Author or source (optional)
            <input name="author" value={draft.author} onChange={updateField} className={fieldStyle} />
          </label>
          <label className={labelStyle}>
            Personal reflection (optional)
            <textarea name="reflection" rows={3} value={draft.reflection} onChange={updateField} className={fieldStyle} />
          </label>
          <label className={labelStyle}>
            Category
            <select name="category" value={draft.category} onChange={updateField} className={fieldStyle}>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={snapshot === null}
              className="rounded-xl bg-teal-300 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-200"
            >
              {editingId === null ? "Save Note" : "Save Changes"}
            </button>
            {editingId !== null && (
              <button type="button" onClick={resetForm} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:border-teal-400">
                Cancel
              </button>
            )}
          </div>
        </form>

        <div className="min-w-0">
          <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <label className={labelStyle}>
              Search notes
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className={fieldStyle} />
            </label>
            <label className={labelStyle}>
              Filter by category
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={fieldStyle}>
                <option value="">All categories</option>
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
          </div>

          {visibleNotes.length === 0 ? (
            <p role="status" className="rounded-xl border border-dashed border-slate-700 px-4 py-8 text-center text-slate-400">
              {notes.length === 0 ? "Your saved quotes, thoughts, and reflections will appear here." : "No notes match. Try a different keyword or category."}
            </p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {visibleNotes.map((note) => (
                <li key={note.id} className="dashboard-inset flex min-w-0 flex-col rounded-xl p-4">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <span className="rounded-full bg-teal-500/10 px-2.5 py-1 text-sm font-medium text-teal-300">{note.category}</span>
                    <button
                      type="button"
                      onClick={() => toggleFavourite(note.id)}
                      aria-label={`Favourite: ${note.quote}`}
                      aria-pressed={Boolean(note.favourite)}
                      title={note.favourite ? "Unmark favourite" : "Mark as favourite"}
                      className={`shrink-0 rounded-lg p-2 hover:bg-teal-400/10 ${note.favourite ? "text-teal-300" : "text-slate-400"}`}
                    >
                      <Star size={18} fill={note.favourite ? "currentColor" : "none"} aria-hidden="true" />
                    </button>
                  </div>
                  <p className="whitespace-pre-wrap wrap-anywhere font-medium text-slate-100">{note.quote}</p>
                  {note.author && <p className="mt-2 wrap-anywhere text-sm text-slate-400">{note.author}</p>}
                  {note.reflection && (
                    <p className="mt-3 whitespace-pre-wrap wrap-anywhere border-l-2 border-teal-400/50 pl-3 text-sm text-slate-300">
                      {note.reflection}
                    </p>
                  )}
                  <div className="mt-auto pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
                      <time dateTime={note.createdAt} className="text-sm text-slate-400">
                        {new Date(note.createdAt).toLocaleDateString("en-US", dateFormat)}
                      </time>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => editNote(note)} aria-label={`Edit note: ${note.quote}`} className="rounded-lg px-2 py-2 text-sm text-teal-400 hover:bg-teal-400/10">
                          Edit
                        </button>
                        <button type="button" onClick={() => deleteNote(note.id)} aria-label={`Delete note: ${note.quote}`} title="Delete note" className="rounded-lg p-2 text-slate-400 hover:bg-rose-400/10 hover:text-rose-400">
                          <Trash2 size={17} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
