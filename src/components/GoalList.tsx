"use client";

import { useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { goalDayKey } from "@/lib/goals";
import { metaOf, readNote, updateNote } from "@/lib/notes";
import { removeOutlineItem, renameOutlineItem, toggleOutlineItem } from "@/lib/outline";
import { usePlan } from "@/lib/store";
import type { NoteMeta } from "@/lib/types";
import { areaColour } from "./Dial";

/**
 * The goals written on a period's page, read back as something to tick rather
 * than as a block of text. A week's goals get a dot a day, because that is
 * how a week is actually kept; a month's or a year's get the one dot the page
 * already holds, because they are done once or they are not.
 *
 * The page itself is unchanged underneath — this reads its lines and writes
 * back to them, so the editor, the Overview cards and the bubble all still
 * show the same thing.
 */
export function GoalList({
  noteKey,
  meta,
  days,
  empty,
  dense = false,
  onAdd,
  headings,
  editing = false,
}: {
  noteKey: string;
  meta?: NoteMeta;
  /** The dates to give each goal a dot for. Omitted: one dot, done or not. */
  days?: string[];
  empty: string;
  /** Tighter, and without the headings — for a card rather than a page. */
  dense?: boolean;
  /** Given, each section gets a line to type a new goal straight into. */
  onAdd?: (heading: string | null, text: string) => void;
  /** Turns each goal into something you can rename or remove. */
  editing?: boolean;
  /**
   * The headings the page would be laid out under. A page nobody has written
   * on yet has no outline to read them from, and without them a day would
   * open with nothing on it — no standing goals, nowhere to type.
   */
  headings?: string[];
}) {
  const goalDays = usePlan((s) => s.goalDays);
  const map = usePlan((s) => s.trees.map);
  const renameGoalDays = usePlan((s) => s.renameGoalDays);
  const setGoalDay = usePlan((s) => s.setGoalDay);
  const setNoteMeta = usePlan((s) => s.setNoteMeta);
  const [busy, setBusy] = useState(false);

  // A heading's dot is its area's colour, found by name in the tree — not by
  // where the heading happens to sit on this page. Colour follows the area,
  // so Outdoors is the same colour on every page and in every chart, and a
  // heading that is not an area (Miscellaneous) takes none.
  const areaIds = map.nodes[map.rootId]?.childIds ?? [];
  const colourOf = (heading: string | null) => {
    const at = areaIds.findIndex(
      (id) => map.nodes[id]?.label.trim().toLowerCase() === heading?.trim().toLowerCase(),
    );
    return at >= 0 ? areaColour(at) : "var(--faint)";
  };

  const items = meta?.outline ?? [];
  const isHeading = (i: { checkable?: boolean }) => i.checkable === false;

  // A heading, then the goals under it. A heading with nothing written under
  // it yet is left out: the page still has it, but there is nothing to tick.
  const sections: {
    heading: string | null;
    goals: { text: string; done: boolean; at: number }[];
  }[] = [];
  items.forEach((item, at) => {
    if (isHeading(item)) {
      sections.push({ heading: item.text, goals: [] });
      return;
    }
    if (!sections.length) sections.push({ heading: null, goals: [] });
    sections[sections.length - 1].goals.push({ text: item.text, done: !!item.done, at });
  });
  const known = new Set(sections.map((s) => s.heading));
  const blanks = (onAdd ? (headings ?? []) : [])
    .filter((name) => !known.has(name))
    .map((heading) => ({ heading, goals: [] as { text: string; done: boolean; at: number }[] }));
  const all = [...sections, ...blanks];
  const shown = onAdd ? all : all.filter((s) => s.goals.length);

  /**
   * Changes a goal's wording, taking its ticked days with it. The days are
   * filed under the wording, so a fixed typo would otherwise orphan a week
   * of dots.
   */
  async function rename(at: number, was: string, next: string) {
    const wanted = next.replace(/\s+/g, " ").trim();
    if (busy || !wanted || wanted === was) return;
    setBusy(true);
    try {
      const body = await readNote(noteKey);
      const done = body && renameOutlineItem(body.html, at, was, wanted);
      if (!done) return;
      renameGoalDays(noteKey, was, wanted);
      setNoteMeta(noteKey, metaOf(await updateNote(noteKey, done)));
    } finally {
      setBusy(false);
    }
  }

  /** Takes a goal off the page for good. */
  async function remove(at: number, text: string) {
    if (busy) return;
    setBusy(true);
    try {
      const body = await readNote(noteKey);
      const done = body && removeOutlineItem(body.html, at, text);
      if (!done) return;
      setNoteMeta(noteKey, metaOf(await updateNote(noteKey, done)));
    } finally {
      setBusy(false);
    }
  }

  /** Ticks the page's own box, which is what a month or a year is kept by. */
  async function toggle(at: number, text: string) {
    if (busy) return;
    setBusy(true);
    try {
      const body = await readNote(noteKey);
      const html = body && toggleOutlineItem(body.html, at, text);
      if (!html) return;
      setNoteMeta(noteKey, metaOf(await updateNote(noteKey, { html })));
    } finally {
      setBusy(false);
    }
  }

  if (!shown.length) {
    return <p className={dense ? "text-base text-faint" : "py-8 text-sm text-faint"}>{empty}</p>;
  }

  return (
    <div>
      {shown.map((section, s) => (
        <section key={`${section.heading}-${s}`} className={dense ? "mb-1" : "mb-7"}>
          {section.heading && !dense && (
            <div className="mb-2.5 flex items-baseline gap-2.5">
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 translate-y-px rounded-full"
                style={{ background: colourOf(section.heading) }}
              />
              <h2 className="display text-[1.05rem]">{section.heading}</h2>
              <span className="h-px flex-1 bg-edge" />
              <span className="text-xs text-faint tabular-nums">
                {section.goals.filter((g) => g.done).length}/{section.goals.length}
              </span>
            </div>
          )}

          <ul>
            {section.goals.map((goal) => (
              <li
                key={`${goal.at}-${goal.text}`}
                className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${
                  dense ? "py-1" : "border-t border-edge py-2.5 first:border-t-0"
                }`}
              >
                {editing && !dense ? (
                  <GoalText
                    key={`edit-${goal.at}`}
                    text={goal.text}
                    onSave={(next) => void rename(goal.at, goal.text, next)}
                  />
                ) : (
                  <span
                    className={`min-w-0 flex-1 ${dense ? "basis-24 truncate text-base" : "basis-40 text-[1.02rem]"} ${
                      goal.done && !days ? "text-faint line-through" : "text-fg"
                    }`}
                  >
                    {goal.text}
                  </span>
                )}

                {editing && !dense && (
                  <button
                    onClick={() => void remove(goal.at, goal.text)}
                    disabled={busy}
                    aria-label={`Remove ${goal.text}`}
                    className="shrink-0 rounded-full p-1.5 text-faint transition hover:bg-dangersoft hover:text-dangerink"
                  >
                    <Trash2 size={15} />
                  </button>
                )}

                {days ? (
                  <span className={`flex shrink-0 items-center ${dense ? "gap-1" : "gap-1.5"}`}>
                    {days.map((day) => {
                      const on = !!goalDays[goalDayKey(noteKey, goal.text)]?.[day];
                      const date = new Date(`${day}T00:00:00`);
                      return (
                        <button
                          key={day}
                          onClick={() => setGoalDay(noteKey, goal.text, day, !on)}
                          aria-pressed={on}
                          aria-label={`${goal.text} on ${date.toLocaleDateString(undefined, {
                            weekday: "long",
                          })}`}
                          title={date.toLocaleDateString(undefined, {
                            weekday: "long",
                            day: "numeric",
                            month: "short",
                          })}
                          className={`flex items-center justify-center rounded-full border text-[10px] transition ${
                            dense ? "h-[22px] w-[22px]" : "h-7 w-7"
                          } ${
                            on
                              ? "border-transparent bg-done text-white"
                              : "border-edge2 text-faint hover:border-accent hover:text-accentink"
                          }`}
                        >
                          {on ? (
                            <Check size={dense ? 11 : 13} />
                          ) : (
                            date.toLocaleDateString(undefined, { weekday: "narrow" })
                          )}
                        </button>
                      );
                    })}
                  </span>
                ) : (
                  <button
                    onClick={() => void toggle(goal.at, goal.text)}
                    disabled={busy}
                    aria-pressed={goal.done}
                    aria-label={`${goal.done ? "Untick" : "Tick"} ${goal.text}`}
                    className={`flex shrink-0 items-center justify-center rounded-full border transition ${
                      dense ? "h-[22px] w-[22px]" : "h-7 w-7"
                    } ${
                      goal.done
                        ? "border-transparent bg-done text-white"
                        : "border-edge2 text-transparent hover:border-accent hover:text-accent/40"
                    }`}
                  >
                    <Check size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {onAdd && <AddGoal onAdd={(text) => onAdd(section.heading, text)} />}
        </section>
      ))}
    </div>
  );
}

/**
 * A goal's wording, while the page is being edited. It keeps what is typed
 * to itself until the field is left or Enter is pressed, so every keystroke
 * does not rewrite the page — and Escape puts the old wording back.
 */
function GoalText({ text, onSave }: { text: string; onSave: (next: string) => void }) {
  const [draft, setDraft] = useState(text);
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onSave(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(text);
          e.currentTarget.blur();
        }
      }}
      aria-label={`Rename ${text}`}
      className="min-w-0 flex-1 basis-40 rounded-lg border border-edge bg-surface2 px-2.5 py-1 text-[1.02rem] text-fg outline-none focus:border-accent"
    />
  );
}

/** A line to type a goal straight into, which gets its boxes at once. */
function AddGoal({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text);
        setText("");
      }}
      className="flex items-center gap-2.5 border-t border-edge py-2"
    >
      <Plus size={14} className="shrink-0 text-faint" />
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add a goal…"
        className="min-w-0 flex-1 bg-transparent text-[1.02rem] text-fg outline-none placeholder:text-faint"
      />
    </form>
  );
}
