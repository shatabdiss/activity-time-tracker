import { useState } from "react";
import { activityCategories, formatTime, sessionCategory, sessionEndTimestamp, sessionName } from "./tracker";

const inputStyle = "min-w-0 rounded-xl border border-slate-700 bg-[#0b1120] px-3 py-2 text-slate-100 scheme-dark";
const labelStyle = "flex min-w-0 flex-col gap-2 text-sm text-slate-300";

function localDateTime(timestamp) {
  if (timestamp === null) return "";
  const date = new Date(timestamp);
  return new Date(timestamp - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export default function SessionEditor({ record, onSave, onCancel }) {
  const originalStart = Date.parse(record.date);
  const originalEnd = sessionEndTimestamp(record);
  const originalStartInput = localDateTime(originalStart);
  const originalEndInput = localDateTime(originalEnd);
  const [draft, setDraft] = useState({
    name: sessionName(record),
    category: sessionCategory(record),
    description: record.description ?? "",
    start: originalStartInput,
    end: originalEndInput,
  });
  const [saveError, setSaveError] = useState("");

  const parsedStart = Date.parse(draft.start);
  const parsedEnd = draft.end ? Date.parse(draft.end) : null;
  const startChanged = parsedStart !== Date.parse(originalStartInput);
  const endChanged = parsedEnd !== (originalEndInput ? Date.parse(originalEndInput) : null);
  const timeChanged = startChanged || endChanged;
  const start = startChanged ? parsedStart : originalStart;
  const end = endChanged ? parsedEnd : originalEnd;
  const validTimes = !timeChanged || (Number.isFinite(start) && Number.isFinite(end) && end >= start);
  const duration = timeChanged && validTimes ? Math.floor((end - start) / 1000) : record.duration;

  function update(event) {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setSaveError("");
  }

  function submit(event) {
    event.preventDefault();
    const name = draft.name.trim();
    if (!name) {
      setSaveError("Enter an activity name.");
      return;
    }
    if (!validTimes) {
      setSaveError("Enter a start and end time, with the end time on or after the start.");
      return;
    }

    const changes = { activity: name, category: draft.category, description: draft.description.trim() };
    if (timeChanged) {
      changes.date = new Date(start).toISOString();
      changes.endTime = new Date(end).toISOString();
      changes.duration = duration;
    }
    const error = onSave(changes);
    if (error) setSaveError(error);
  }

  return (
    <form aria-label="Edit session" onSubmit={submit} className="mt-4 space-y-4 border-t border-slate-700 pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelStyle}>
          Activity Name
          <input name="name" value={draft.name} onChange={update} required className={inputStyle} />
        </label>
        <label className={labelStyle}>
          Category
          <select name="category" value={draft.category} onChange={update} className={inputStyle}>
            {activityCategories.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
        <label className={`${labelStyle} sm:col-span-2`}>
          Description
          <textarea name="description" rows={2} value={draft.description} onChange={update} className={inputStyle} />
        </label>
        <label className={labelStyle}>
          Start Time
          <input type="datetime-local" name="start" step={1} value={draft.start} onChange={update} required className={inputStyle} />
        </label>
        <label className={labelStyle}>
          End Time
          <input type="datetime-local" name="end" step={1} value={draft.end} onChange={update} className={inputStyle} />
        </label>
      </div>
      <p className="text-sm text-slate-300">
        Duration <output className="ml-2 font-semibold text-teal-400 tabular-nums">{validTimes ? formatTime(duration) : "—"}</output>
      </p>
      {saveError && <p role="alert" className="text-sm text-rose-300">{saveError}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-400">
          Save Changes
        </button>
        <button type="button" onClick={onCancel} className="rounded-xl border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:border-teal-400">
          Cancel
        </button>
      </div>
    </form>
  );
}
