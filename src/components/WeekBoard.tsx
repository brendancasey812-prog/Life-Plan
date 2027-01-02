"use client";

import Link from "next/link";

import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  ListTree,
  PenLine,
  SlidersHorizontal,
  Repeat,
  RotateCcw,
} from "lucide-react";
import { calendarWeekKey, mondayOf, stepWeek, weekDays, weekLabel } from "@/lib/calendarWeek";
import { GoalList } from "./GoalList";
import { StandingGoals } from "./StandingGoals";
import { useGoHome } from "@/lib/goHome";
import { usePlan } from "@/lib/store";
import { appendUnder, metaOf } from "@/lib/notes";
import { NoteEditor } from "./NoteEditor";
import { NoteGallery } from "./NoteGallery";

/**
 * This week's goals: a page per calendar week, Monday to Sunday. Not the
 * standing list that comes round every week, and not the 52-cell grid either,
 * whose weeks start on the weekday the user was born — this is the week as a
 * diary keeps it, so "the week of 12 October" means what it says.
 */
export function WeekBoard() {
  const focused = usePlan((s) => s.focus.week);
  const setWeekFocus = usePlan((s) => s.setWeekFocus);
  const map = usePlan((s) => s.trees.map);
  const notes = usePlan((s) => s.notes);
  const setNoteMeta = usePlan((s) => s.setNoteMeta);
  const [layout, setLayout] = useState(0);
  const [writing, setWriting] = useState(false);
  const [editing, setEditing] = useState(false);

  const thisWeek = mondayOf();
  const monday = focused ?? thisWeek;
  const noteKey = calendarWeekKey(monday);
  const isThisWeek = monday === thisWeek;

  const pathname = usePathname();
  useGoHome(pathname, () => setWeekFocus(null));

  const headings = useMemo(() => {
    const areas = (map.nodes[map.rootId]?.childIds ?? [])
      .map((id) => map.nodes[id]?.label)
      .filter((label): label is string => !!label);
    return [...areas, "Miscellaneous"];
  }, [map]);

  const days = weekDays(monday);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-5 py-7 sm:px-9">
        <p className="eyebrow">Weekly goals</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="display text-[1.9rem] leading-none sm:text-[2.4rem]">
            {weekLabel(monday)}
          </h1>
          <span className="flex items-center gap-1">
            <button
              onClick={() => setWeekFocus(stepWeek(monday, -1))}
              aria-label="The week before"
              className="rounded-full border border-edge p-1.5 text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => setWeekFocus(stepWeek(monday, 1))}
              aria-label="The week after"
              className="rounded-full border border-edge p-1.5 text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <ChevronRight size={16} />
            </button>
          </span>
          {!isThisWeek && (
            <button
              onClick={() => setWeekFocus(null)}
              className="flex items-center gap-1.5 rounded-full border border-edge px-3 py-1 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <RotateCcw size={12} /> This week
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
        {/* What comes round every week, then the week's own categories. */}
        <div className="mt-7">
          <StandingGoals monday={monday} editing={editing} />
          <GoalList
            noteKey={noteKey}
            meta={notes[noteKey]}
            days={days}
            empty="Nothing written for this week yet — press Write and put it down."
            // A goal typed here gets its seven boxes at once, under the
            // category it was typed in.
            onAdd={async (heading, text) => {
              const body = await appendUnder(noteKey, heading, text);
              if (body) setNoteMeta(noteKey, metaOf(body));
            }}
            // The things that come round every week sit above the ones
            // written for this week alone.
            headings={headings}
            editing={editing}
          />
        </div>

        {/* Said once, at the foot of the page, rather than under every
            category that happens to have one. */}
        <p className="mt-6 text-xs text-faint">
          <Repeat size={11} className="inline-block -translate-y-px text-faint" /> Recurring goals
          come round again and again, and are kept on the{" "}
          <Link href="/tracker" className="text-accentink underline underline-offset-4">
            Tracker
          </Link>
          . Everything under a category belongs to this week alone.
        </p>

        {writing && (
          <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <section className="flex min-h-[26rem] flex-col overflow-hidden rounded-2xl border border-edge bg-surface">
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
                noteKey={noteKey}
                placeholder="What has to happen this week?"
                sections={{ names: headings, token: layout, auto: true }}
              />
            </section>

            <section className="rounded-2xl border border-edge bg-surface p-4 sm:p-5">
              <h2 className="eyebrow flex items-center gap-2">
                <ImageIcon size={14} className="text-accentink" /> Pictures
              </h2>
              <p className="mt-1 mb-4 text-xs text-faint">Anything this week is about.</p>
              <NoteGallery noteKey={noteKey} />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
