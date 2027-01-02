"use client";

import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  ListTree,
  PenLine,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { calendarWeekKey, iso, mondayOf, weekDays } from "@/lib/calendarWeek";
import { mdyLong } from "@/lib/dates";
import { useGoHome } from "@/lib/goHome";
import { useHydrated } from "@/lib/hydrated";
import { appendUnder, dayNoteKey, metaOf } from "@/lib/notes";
import { usePlan } from "@/lib/store";
import { GoalList } from "./GoalList";
import { StandingGoals } from "./StandingGoals";
import { NoteEditor } from "./NoteEditor";
import { NoteGallery } from "./NoteGallery";

const DAY = 24 * 60 * 60 * 1000;

/**
 * A day of its own. The week says what the week is for and the month what the
 * month is for; this is the layer underneath — what today is for, ticked off
 * as it happens. A page per date, laid out under the same life categories as
 * every other goal page, so what is done today counts towards the same five
 * areas as everything else.
 */
export function DayBoard() {
  const hydrated = useHydrated();
  const map = usePlan((s) => s.trees.map);
  const notes = usePlan((s) => s.notes);
  const setNoteMeta = usePlan((s) => s.setNoteMeta);

  const today = hydrated ? iso(new Date()) : "";
  const [day, setDay] = useState("");
  const on = day || today;
  const key = dayNoteKey(on);
  const [writing, setWriting] = useState(false);
  const [editing, setEditing] = useState(false);
  const monday = mondayOf(new Date(`${on || iso(new Date())}T00:00:00`));
  const weekKey = calendarWeekKey(monday);
  const [layout, setLayout] = useState(0);

  useGoHome("/day", () => {
    setDay("");
    setWriting(false);
  });

  const headings = useMemo(() => {
    const areas = (map.nodes[map.rootId]?.childIds ?? [])
      .map((id) => map.nodes[id]?.label)
      .filter((label): label is string => !!label);
    return [...areas, "Miscellaneous"];
  }, [map]);

  /**
   * What an untouched day starts as: three lines for what the day is for,
   * then a line under each area of the plan. Empty lines are not goals, so
   * they cost nothing if they go unused — they are there so filling the day
   * in is typing, not deciding on a structure first.
   */
  const template = useMemo(() => {
    const line = `<li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p></p></div></li>`;
    const block = (name: string, lines: number) =>
      `<h3>${name}</h3><ul data-type="taskList">${line.repeat(lines)}</ul>`;
    return [block("Today", 3), ...headings.map((name) => block(name, 1))].join("");
  }, [headings]);

  const step = (delta: number) =>
    setDay(iso(new Date(new Date(`${on}T00:00:00`).getTime() + delta * DAY)));

  if (!hydrated) return null;

  const named = new Date(`${on}T00:00:00`);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-5 py-7 sm:px-9">
        <p className="eyebrow">
          {named.toLocaleDateString(undefined, { weekday: "long" })}
          {on === today ? " · today" : ""}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="display text-[1.9rem] leading-none sm:text-[2.6rem] tabular-nums">
            {mdyLong(named)}
          </h1>
          <span className="flex items-center gap-1">
            <button
              onClick={() => step(-1)}
              aria-label="The day before"
              className="rounded-full border border-edge p-1.5 text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => step(1)}
              aria-label="The day after"
              className="rounded-full border border-edge p-1.5 text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <ChevronRight size={16} />
            </button>
          </span>
          {on !== today && (
            <button
              onClick={() => setDay("")}
              className="flex items-center gap-1.5 rounded-full border border-edge px-3 py-1 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <RotateCcw size={12} /> Today
            </button>
          )}
          <button
            onClick={() => setEditing((v) => !v)}
            aria-pressed={editing}
            className={`ml-auto flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
              editing
                ? "border-transparent bg-accent text-white"
                : "border-edge text-muted hover:bg-surface2 hover:text-fg"
            }`}
          >
            <SlidersHorizontal size={13} /> {editing ? "Done" : "Edit"}
          </button>
          <button
            onClick={() => setWriting((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition ${
              writing
                ? "border-transparent bg-accent text-white"
                : "border-edge text-muted hover:bg-surface2 hover:text-fg"
            }`}
          >
            <PenLine size={13} /> {writing ? "Done writing" : "Write"}
          </button>
        </div>

        {editing && (
          <p className="mt-4 rounded-xl bg-surface2 px-4 py-2.5 text-sm text-muted">
            Type over anything to rename it, and use the bin to remove it. A renamed goal keeps the
            days it was ticked on. Recurring rows carry their own settings — how often, how many,
            which area.
          </p>
        )}
        <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>
            {/* What comes round, then the day's own categories. A weekly
                target gets one press here, logged against this day's week. */}
            <StandingGoals monday={monday} day={on} editing={editing} />
            <GoalList
              noteKey={key}
              meta={notes[key]}
              empty="Nothing down for this day yet — press Write and say what it is for."
              onAdd={async (heading, text) => {
                const body = await appendUnder(key, heading, text);
                if (body) setNoteMeta(key, metaOf(body));
              }}
              headings={headings}
              editing={editing}
            />
          </div>

          {/* What the week is asking for, while the day is being written. */}
          <aside className="lg:border-l lg:border-edge lg:pl-7">
            <p className="eyebrow">This week</p>
            <div className="mt-3">
              <GoalList
                noteKey={weekKey}
                meta={notes[weekKey]}
                days={weekDays(monday)}
                dense
                empty="Nothing set for the week."
              />
            </div>
          </aside>
        </div>

        {writing && (
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <section className="flex min-h-[24rem] flex-col overflow-hidden rounded-2xl border border-edge bg-surface">
              <div className="flex justify-end border-b border-edge px-3 py-2">
                <button
                  onClick={() => setLayout((n) => n + 1)}
                  title="Add a heading for each life category, and one for the rest"
                  className="flex items-center gap-1.5 rounded-full border border-edge px-3 py-1.5 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
                >
                  <ListTree size={13} className="text-accentink" />
                  By category
                </button>
              </div>
              <NoteEditor
                noteKey={key}
                placeholder="What is today for?"
                sections={{ names: headings, token: layout, auto: true }}
                template={template}
              />
            </section>

            <section className="rounded-2xl border border-edge bg-surface p-4 sm:p-5">
              <h2 className="eyebrow flex items-center gap-2">
                <ImageIcon size={14} className="text-accentink" /> Pictures
              </h2>
              <p className="mt-1 mb-4 text-xs text-faint">Anything today was about.</p>
              <NoteGallery noteKey={key} />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
