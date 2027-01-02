"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  ListTree,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  PenLine,
  SlidersHorizontal,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useGoHome } from "@/lib/goHome";
import { appendUnder, metaOf } from "@/lib/notes";
import { usePlan } from "@/lib/store";
import { useGoalPage, type Scope } from "@/lib/useGoalPage";
import { GoalList } from "./GoalList";
import { NoteEditor } from "./NoteEditor";
import { NoteGallery } from "./NoteGallery";

export type { Scope };

/**
 * A notepad for a year's or a month's goals. It is not a separate copy: the
 * page it opens is the very one behind the matching `Age N` or month bubble
 * in My Life, so writing here shows up there and the other way round.
 *
 * The steppers walk to any other period in the plan — the bubble behind it is
 * generated on arrival if nobody has been there yet — and where they land is
 * the plan's focus, so the header label and the dashboard's cards follow.
 */
export function GoalsBoard({ scope }: { scope: Scope }) {
  const { period, noteKey, meta, trail, canPrev, canNext, isToday, step, today } =
    useGoalPage(scope);

  const pathname = usePathname();
  useGoHome(pathname, today);

  // The headings a goal page is laid out under: what the plan is built around,
  // plus one for everything that belongs to none of them.
  const map = usePlan((s) => s.trees.map);
  const setNoteMeta = usePlan((s) => s.setNoteMeta);
  const [layout, setLayout] = useState(0);
  const [writing, setWriting] = useState(false);
  const [editing, setEditing] = useState(false);
  const headings = useMemo(() => {
    const areas = (map.nodes[map.rootId]?.childIds ?? [])
      .map((id) => map.nodes[id]?.label)
      .filter((label): label is string => !!label);
    return [...areas, "Miscellaneous"];
  }, [map]);

  const unit = scope === "year" ? "year" : "month";

  if (!noteKey) {
    return (
      <div className="flex h-full items-center justify-center px-6">
        <div className="max-w-sm text-center">
          <p className="text-sm text-muted">
            There is no {scope === "year" ? `Age ${period.age}` : period.title.split("—")[1]} bubble
            in My Life to attach this to — it looks like it was renamed or deleted.
          </p>
          <Link
            href="/life"
            className="mt-3 inline-block text-sm text-accentink underline underline-offset-4"
          >
            Open the bubbles
          </Link>
        </div>
      </div>
    );
  }

  const [eyebrow, heading] = period.title.split(" — ");

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-5 py-7 sm:px-9">
        <p className="eyebrow">{eyebrow}</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="display text-[1.9rem] leading-none sm:text-[2.6rem]">{heading}</h1>
          <span className="flex items-center gap-1">
            <button
              onClick={() => step(-1)}
              disabled={!canPrev}
              aria-label={`The ${unit} before`}
              className="rounded-full border border-edge p-1.5 text-muted transition enabled:hover:bg-surface2 enabled:hover:text-fg disabled:opacity-30"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => step(1)}
              disabled={!canNext}
              aria-label={`The ${unit} after`}
              className="rounded-full border border-edge p-1.5 text-muted transition enabled:hover:bg-surface2 enabled:hover:text-fg disabled:opacity-30"
            >
              <ChevronRight size={16} />
            </button>
          </span>
          {!isToday && (
            <button
              onClick={today}
              className="flex items-center gap-1.5 rounded-full border border-edge px-3 py-1 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <RotateCcw size={12} />
              {scope === "year" ? "This year" : "This month"}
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

        <Link
          href="/life"
          className="mt-2 inline-flex items-center gap-1.5 text-xs text-faint transition hover:text-fg"
        >
          <Sparkles size={12} />
          {trail.join("  ›  ")}
          <ArrowUpRight size={12} />
        </Link>

        {editing && (
          <p className="mt-4 rounded-xl bg-surface2 px-4 py-2.5 text-sm text-muted">
            Type over anything to rename it, and use the bin to remove it. A renamed goal keeps the
            days it was ticked on. Recurring rows carry their own settings — how often, how many,
            which area.
          </p>
        )}
        {/* Done once or not at all: a month's goal and a year's each get the
            one tick the page itself already holds. */}
        <div className="mt-7">
          <GoalList
            noteKey={noteKey}
            meta={meta}
            empty={`Nothing written for this ${unit} yet — press Write and put it down.`}
            // A month's and a year's goals are typed in the same way as a
            // week's: a line under the category they belong to.
            onAdd={async (heading, text) => {
              const body = await appendUnder(noteKey, heading, text);
              if (body) setNoteMeta(noteKey, metaOf(body));
            }}
            headings={headings}
            editing={editing}
          />
        </div>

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
                sections={{ names: headings, token: layout, auto: true }}
                placeholder={
                  scope === "year"
                    ? "What does this year need to be? Write it down, break it into steps…"
                    : "What has to happen this month to keep the year on track?"
                }
              />
            </section>

            <section className="rounded-2xl border border-edge bg-surface p-4 sm:p-5">
              <h2 className="eyebrow flex items-center gap-2">
                <ImageIcon size={14} className="text-accentink" /> Pictures
              </h2>
              <p className="mt-1 mb-4 text-xs text-faint">
                Screenshots, photos, anything worth looking at.
              </p>
              <NoteGallery noteKey={noteKey} />
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
