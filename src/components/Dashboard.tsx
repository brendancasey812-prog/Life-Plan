"use client";

import { useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  LayoutGrid,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useGoHome } from "@/lib/goHome";
import { usePlan } from "@/lib/store";
import type { Widget, WidgetKind } from "@/lib/types";
import { WEEKS_PER_YEAR, currentCell, weeksLived } from "@/lib/weeks";
import { MONTHS } from "@/lib/seed";
import { WIDGETS, WidgetBody } from "./widgets";
import { Ring, areaColour } from "./Dial";
import { periodKey, rateOf } from "@/lib/tracker";
import { useHydrated } from "@/lib/hydrated";

/**
 * How wide a card sits on the board. Four columns on a wide screen, two on a
 * tablet — where anything wider than one column simply takes the row — and one
 * on a phone, so a card is never narrower than it can be read at.
 */
const SPANS: Record<1 | 2 | 3 | 4, string> = {
  1: "lg:col-span-1",
  2: "sm:col-span-2 lg:col-span-2",
  3: "sm:col-span-2 lg:col-span-3",
  4: "sm:col-span-2 lg:col-span-4",
};

/**
 * The board in three bands, by how far out a card looks: what is in front of
 * you, the year it sits in, and the whole plan behind it. A card's band comes
 * from what it is, so the grouping needs nothing saved and Customise keeps
 * working exactly as it did — order inside a band is still the user's.
 */
const BANDS: { key: string; label: string; note: string; kinds: WidgetKind[] }[] = [
  {
    key: "now",
    label: "This week",
    note: "What is in front of you",
    kinds: ["tracker", "weekGoals", "weeklyGoals", "reminders", "scratch", "date"],
  },
  {
    key: "year",
    label: "This year",
    note: "The months either side of now",
    kinds: ["monthGoals", "yearGoals", "lastMonthGoals", "lastYearGoals"],
  },
  {
    key: "plan",
    label: "The long run",
    note: "Where it is all going",
    kinds: ["lifeGoals", "bubbles", "lifeMap", "weeks", "recentNotes", "age"],
  },
];

const bandOf = (kind: WidgetKind) => BANDS.find((b) => b.kinds.includes(kind))?.key ?? "plan";

/** The entry tab: a board of cards you arrange yourself. */
export function Dashboard() {
  const widgets = usePlan((s) => s.widgets);
  const addWidget = usePlan((s) => s.addWidget);
  const removeWidget = usePlan((s) => s.removeWidget);
  const resizeWidget = usePlan((s) => s.resizeWidget);
  const moveWidget = usePlan((s) => s.moveWidget);
  const nudgeWidget = usePlan((s) => s.nudgeWidget);
  const resetWidgets = usePlan((s) => s.resetWidgets);

  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const dragged = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useGoHome("/", () => {
    setEditing(false);
    setAdding(false);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  });

  // While the board is being arranged it stays one flat list: moving a card
  // between bands has to be possible, and a band heading in the way of a drag
  // would make that guesswork.
  const bands = useMemo(
    () =>
      BANDS.map((band) => ({
        ...band,
        items: widgets.filter((w) => bandOf(w.kind) === band.key),
      })).filter((band) => band.items.length > 0),
    [widgets],
  );

  const card = (w: Widget) => (
    <li
      key={w.id}
      className={`${SPANS[w.span]} ${over === w.id ? "opacity-60" : ""}`}
      draggable={editing}
      onDragStart={(e) => {
        dragged.current = w.id;
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => {
        dragged.current = null;
        setOver(null);
      }}
      onDragOver={(e) => {
        if (!editing || !dragged.current || dragged.current === w.id) return;
        e.preventDefault();
        setOver(w.id);
      }}
      onDragLeave={() => setOver((id) => (id === w.id ? null : id))}
      onDrop={(e) => {
        e.preventDefault();
        if (dragged.current) moveWidget(dragged.current, w.id);
        dragged.current = null;
        setOver(null);
      }}
    >
      <WidgetCard
        widget={w}
        editing={editing}
        onRemove={() => removeWidget(w.id)}
        onResize={(span) => resizeWidget(w.id, span)}
        onNudge={(delta) => nudgeWidget(w.id, delta)}
      />
    </li>
  );

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
        <Today />

        <header
          className={`mt-7 mb-4 flex items-center gap-3 ${
            editing
              ? "sticky top-0 z-20 -mx-4 border-b border-edge bg-sheetsolid px-4 py-2 sm:-mx-8 sm:px-8"
              : ""
          }`}
        >
          <span className="flex-1" />
          {editing && (
            <button
              onClick={resetWidgets}
              className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <RotateCcw size={13} /> Reset layout
            </button>
          )}
          <button
            onClick={() => {
              setEditing((v) => !v);
              setAdding(false);
            }}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm transition ${
              editing
                ? "border-transparent bg-accent text-white hover:brightness-110"
                : "border-edge bg-surface text-muted hover:bg-surface2 hover:text-fg"
            }`}
          >
            {editing ? <Check size={15} /> : <LayoutGrid size={15} />}
            {editing ? "Done" : "Customise"}
          </button>
        </header>

        {editing && (
          <div className="mb-4 rounded-2xl border border-edge bg-surface p-3">
            <button
              onClick={() => setAdding((v) => !v)}
              className="flex items-center gap-2 text-sm font-medium text-accentink"
            >
              <Plus size={15} /> Add a card
            </button>
            {adding && (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {(Object.keys(WIDGETS) as WidgetKind[]).map((kind) => {
                  const { label, hint, icon: Icon } = WIDGETS[kind];
                  return (
                    <li key={kind}>
                      <button
                        onClick={() => {
                          addWidget(kind);
                          setAdding(false);
                        }}
                        className="flex w-full items-start gap-2.5 rounded-xl border border-edge bg-surface2 p-3 text-left transition hover:border-edge2"
                      >
                        <Icon size={15} className="mt-0.5 shrink-0 text-accentink" />
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{label}</span>
                          <span className="block text-xs text-faint">{hint}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-xs text-faint">
              Drag a card to move it, or use the arrows beside its name, and 1 – 4 to set how many
              columns it takes. A card sits under the heading it belongs to.
            </p>
          </div>
        )}

        {widgets.length === 0 ? (
          <p className="py-20 text-center text-sm text-faint">
            No cards. Hit <span className="text-muted">Customise</span> to add some.
          </p>
        ) : editing ? (
          <ul className="grid grid-flow-row-dense gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {widgets.map(card)}
          </ul>
        ) : (
          bands.map((band) => (
            <section key={band.key} className="mb-11">
              <div className="mb-4 flex items-baseline gap-3">
                <h2 className="display text-[1.3rem] text-fg">{band.label}</h2>
                <span className="h-px flex-1 bg-edge" />
                <p className="text-xs text-faint">{band.note}</p>
              </div>
              <ul className="grid grid-flow-row-dense items-start gap-x-5 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
                {band.items.map(card)}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * The strip across the top: the date, how far through the year of your life
 * you are, and the count of weeks behind you. It was three cards competing
 * with the goals for the first screen; as one line it says the same thing and
 * leaves the room to what is actually being planned.
 */
function Today() {
  const { birthDate, lifespan, name } = usePlan((s) => s.settings);
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const tree = usePlan((s) => s.trees.map);
  const hydrated = useHydrated();

  const { age, week } = currentCell(birthDate);
  const lived = weeksLived(birthDate);
  const total = (lifespan + 1) * WEEKS_PER_YEAR;
  const through = Math.min(100, Math.round((week / WEEKS_PER_YEAR) * 100));
  const now = new Date();

  // One ring per area of the plan, filled by how the tracked things under it
  // are actually going. The week as five shapes, read in a glance.
  const rings = useMemo(() => {
    if (!hydrated) return [];
    const root = tree.nodes[tree.rootId];
    const today = new Date();
    return (root?.childIds ?? [])
      .map((id) => tree.nodes[id])
      .filter(Boolean)
      .map((area, i) => {
        const mine = habits.filter((h) => !h.archivedAt && h.categoryId === area.id);
        let met = 0;
        let of = 0;
        for (const habit of mine) {
          const span = habit.cadence === "daily" ? 28 : habit.cadence === "weekly" ? 8 : 6;
          const here = rateOf(log, habit, periodKey(habit.cadence, today), span);
          met += here.met;
          of += here.of;
        }
        return { id: area.id, label: area.label, colour: areaColour(i), met, of };
      })
      .filter((r) => r.of > 0);
  }, [hydrated, tree, habits, log]);

  return (
    <header className="pb-7">
      <p className="eyebrow">
        {now.toLocaleDateString(undefined, { weekday: "long" })} · {MONTHS[now.getMonth()]}{" "}
        {now.getDate()}, {now.getFullYear()}
      </p>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <h1 className="display text-[2.4rem] leading-none sm:text-[3.4rem]">
            {name ? `${name}, ` : ""}
            <span className="tabular-nums">{age}</span>
          </h1>
          <p className="mt-2.5 text-sm text-muted">
            Week <span className="tabular-nums text-fg">{week + 1}</span> ·{" "}
            <span className="tabular-nums text-fg">{through}%</span> through your {age + 1}th year ·{" "}
            <span className="tabular-nums">{lived.toLocaleString()}</span> weeks lived of{" "}
            <span className="tabular-nums">{total.toLocaleString()}</span>
          </p>
        </div>

        {rings.length > 0 && (
          <div className="flex flex-wrap items-start gap-5">
            {rings.map((r) => (
              <Ring
                key={r.id}
                value={r.met}
                of={Math.max(1, r.of)}
                size={58}
                colour={r.colour}
                label={r.label}
                centre={`${Math.round((r.met / r.of) * 100)}%`}
              />
            ))}
          </div>
        )}
      </div>
    </header>
  );
}

function WidgetCard({
  widget,
  editing,
  onRemove,
  onResize,
  onNudge,
}: {
  widget: Widget;
  editing: boolean;
  onRemove: () => void;
  onResize: (span: 1 | 2 | 3 | 4) => void;
  onNudge: (delta: -1 | 1) => void;
}) {
  const { label } = WIDGETS[widget.kind];
  // A card that takes half the board or more is given the room to show it,
  // so the page has a few sizes of thing on it rather than one tile repeated.
  const wide = widget.span >= 2;
  return (
    <div
      className={`raise pane relative rounded-[1.25rem] bg-surface transition hover:bg-surface2 ${
        wide ? "p-5 sm:p-6" : "p-4 sm:p-5"
      } ${editing ? "h-full cursor-grab active:cursor-grabbing" : ""}`}
    >
      {/* Pointer events are off in edit mode so a drag never fires a link. */}
      <div className={editing ? "pointer-events-none" : undefined}>
        <WidgetBody kind={widget.kind} id={widget.id} />
      </div>

      {editing && (
        <div className="absolute inset-x-0 -top-3 flex items-center justify-center gap-1">
          {/* Dragging is a mouse gesture; these move a card on a phone. */}
          <span className="flex items-center gap-0.5 rounded-full border border-edge bg-sheet px-1 py-1 text-[11px] text-faint shadow-sm">
            <button
              onClick={() => onNudge(-1)}
              aria-label={`Move ${label} back`}
              className="flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-surface2 hover:text-fg"
            >
              <ChevronLeft size={13} />
            </button>
            <GripVertical size={12} /> {label}
            <button
              onClick={() => onNudge(1)}
              aria-label={`Move ${label} forward`}
              className="flex h-5 w-5 items-center justify-center rounded-full transition hover:bg-surface2 hover:text-fg"
            >
              <ChevronRight size={13} />
            </button>
          </span>
          <span className="flex items-center gap-0.5 rounded-full border border-edge bg-sheet p-0.5 shadow-sm">
            {([1, 2, 3, 4] as const).map((span) => (
              <button
                key={span}
                onClick={() => onResize(span)}
                aria-label={`${span} column${span > 1 ? "s" : ""}`}
                aria-pressed={widget.span === span}
                className={`h-6 w-6 rounded-full text-[11px] transition ${
                  widget.span === span
                    ? "bg-accentsoft font-medium text-accentink"
                    : "text-faint hover:bg-surface2 hover:text-fg"
                }`}
              >
                {span}
              </button>
            ))}
            <button
              onClick={onRemove}
              aria-label={`Remove ${label}`}
              className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-full text-faint transition hover:bg-dangersoft hover:text-dangerink"
            >
              <Trash2 size={12} />
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
