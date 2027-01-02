"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Flame, Plus, Trash2, X } from "lucide-react";
import { iso, mondayOf } from "@/lib/calendarWeek";
import { useGoHome } from "@/lib/goHome";
import { useHydrated } from "@/lib/hydrated";
import { usePlan } from "@/lib/store";
import {
  CADENCES,
  TRACKER_FROM,
  countAt,
  doneIn,
  daysOf,
  metAt,
  periodKey,
  periodLabel,
  stepPeriod,
  streakOf,
} from "@/lib/tracker";
import type { Cadence, Habit, TrackerLog } from "@/lib/types";
import { Ring, RangeTabs, Run, areaColour } from "./Dial";
import { RANGES, boundsOf, habitOver, periodsIn, type Range } from "@/lib/stats";

/** Sunday first, the way the weeks are shown. */
const DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * What is done on a repeating interval, and whether it actually was. One week
 * at a time: the daily things get a cell a day, and the weekly and monthly
 * ones get a cell per time they are owed, so everything on the screen is a
 * box that is either filled or it is not.
 */
export function Tracker() {
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const tree = usePlan((s) => s.trees.map);
  const addHabit = usePlan((s) => s.addHabit);
  const updateHabit = usePlan((s) => s.updateHabit);
  const deleteHabit = usePlan((s) => s.deleteHabit);
  const setTick = usePlan((s) => s.setTick);

  const hydrated = useHydrated();
  const firstWeek = mondayOf(new Date(`${TRACKER_FROM}T00:00:00`));
  const [week, setWeek] = useState(firstWeek);
  const [adding, setAdding] = useState(false);
  const [range, setRange] = useState<Range>("week");
  /** Null for every area; otherwise the one being looked at on its own. */
  const [area, setArea] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  // The week the plan opens on is only knowable in the browser: this is a
  // static export, so a build-time date would be stale on the shelf.
  const [followed, setFollowed] = useState(false);
  const thisWeek = hydrated ? mondayOf() : firstWeek;
  if (hydrated && !followed) {
    setFollowed(true);
    if (thisWeek > firstWeek) setWeek(thisWeek);
  }

  // `/tracker#<area id>` opens on one area, which is how the Overview's
  // rings lead here.
  useEffect(() => {
    const follow = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      setArea(id || null);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  useGoHome("/tracker", () => {
    setArea(null);
    setWeek(thisWeek > firstWeek ? thisWeek : firstWeek);
    setAdding(false);
    setPendingDelete(null);
  });

  const days = useMemo(() => daysOf(week), [week]);
  const month = periodKey("monthly", week);
  const today = hydrated ? iso(new Date()) : "";

  // The five areas the plan is built around, in the order they sit on the
  // board, and then anything that was not hung off one of them.
  const categories = useMemo(() => {
    const root = tree.nodes[tree.rootId];
    const areas = (root?.childIds ?? []).map((id) => tree.nodes[id]).filter(Boolean);
    const known = new Set(areas.map((a) => a.id));
    const groups = areas.map((area, i) => ({
      id: area.id as string | null,
      label: area.label,
      colour: areaColour(i),
      items: habits.filter((h) => !h.archivedAt && h.categoryId === area.id),
    }));
    const loose = habits.filter(
      (h) => !h.archivedAt && (!h.categoryId || !known.has(h.categoryId)),
    );
    if (loose.length) {
      groups.push({ id: null, label: "Anything else", colour: "var(--faint)", items: loose });
    }
    return groups.filter((g) => g.items.length > 0);
  }, [tree, habits]);

  const areaOptions = useMemo(() => {
    const root = tree.nodes[tree.rootId];
    return (root?.childIds ?? []).map((id) => tree.nodes[id]).filter(Boolean);
  }, [tree]);

  const atStart = week <= firstWeek;
  const deleting = habits.find((h) => h.id === pendingDelete);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-5 py-7 sm:px-9">
        <p className="eyebrow">Tracker</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="display text-[1.9rem] leading-tight sm:text-[2.3rem]">
            {periodLabel("weekly", week)}
          </h1>
          <span className="flex items-center gap-1">
            <button
              onClick={() => setWeek((w) => stepPeriod("weekly", w, -1))}
              disabled={atStart}
              aria-label="The week before"
              className="rounded-full border border-edge p-1.5 text-muted transition enabled:hover:bg-surface2 enabled:hover:text-fg disabled:opacity-30"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => setWeek((w) => stepPeriod("weekly", w, 1))}
              aria-label="The week after"
              className="rounded-full border border-edge p-1.5 text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <ChevronRight size={16} />
            </button>
          </span>
          {week !== thisWeek && (
            <button
              onClick={() => setWeek(thisWeek)}
              className="rounded-full border border-edge px-3 py-1 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
            >
              This week
            </button>
          )}
          <span className="ml-auto text-xs text-faint">{periodLabel("monthly", month)}</span>
        </div>

        {categories.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-6 border-y border-edge py-5">
            <RangeTabs value={range} onChange={(id) => setRange(id as Range)} options={RANGES} />
            {categories.map((group) => {
              const rate = groupRate(group.items, log, range);
              const on = area === group.id;
              return (
                <button
                  key={group.label}
                  onClick={() => setArea(on ? null : (group.id ?? null))}
                  aria-pressed={on}
                  aria-label={`${on ? "Show every area" : `Show only ${group.label}`}`}
                  className={`rounded-xl px-1.5 py-1 transition ${
                    on ? "bg-surface2" : "opacity-100 hover:bg-surface"
                  } ${area && !on ? "opacity-40" : ""}`}
                >
                  <Ring
                    value={rate.done}
                    of={Math.max(1, rate.total)}
                    size={64}
                    colour={group.colour}
                    label={group.label}
                    centre={rate.total ? `${Math.round((rate.done / rate.total) * 100)}%` : "–"}
                  />
                </button>
              );
            })}
            {area && (
              <button
                onClick={() => setArea(null)}
                className="rounded-full border border-edge px-3 py-1 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
              >
                Every area
              </button>
            )}
          </div>
        )}

        {atStart && (
          <p className="mt-2 text-xs text-faint">Tracking starts here — the first week of 2027.</p>
        )}

        {categories.length === 0 ? (
          <p className="py-16 text-center text-sm text-faint">
            Nothing tracked yet. Add the first thing below.
          </p>
        ) : (
          categories
            .filter((group) => !area || group.id === area)
            .map((group) => (
              <section key={group.label} className="mt-8">
                <div className="mb-3 flex items-baseline gap-2.5">
                  <span
                    aria-hidden
                    className="h-2.5 w-2.5 shrink-0 translate-y-px rounded-full"
                    style={{ background: group.colour }}
                  />
                  <h2 className="display text-[1.15rem]">{group.label}</h2>
                  <span className="h-px flex-1 bg-edge" />
                </div>

                <ul className="space-y-1">
                  {group.items.map((habit) => (
                    <HabitRow
                      key={habit.id}
                      habit={habit}
                      log={log}
                      week={week}
                      days={days}
                      month={month}
                      today={today}
                      colour={group.colour}
                      range={range}
                      onTick={(key, count) => setTick(habit.id, key, count)}
                      onRename={(title) => updateHabit(habit.id, { title })}
                      onDelete={() => setPendingDelete(habit.id)}
                    />
                  ))}
                </ul>
              </section>
            ))
        )}

        <div className="mt-9">
          {adding ? (
            <AddHabit
              areas={areaOptions}
              onCancel={() => setAdding(false)}
              onAdd={(habit) => {
                addHabit(habit);
                setAdding(false);
              }}
            />
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="flex items-center gap-2 rounded-xl border border-dashed border-edge2 px-4 py-2.5 text-sm text-muted transition hover:border-accent hover:text-fg"
            >
              <Plus size={15} /> Track something else
            </button>
          )}
        </div>
      </div>

      {deleting && (
        <div className="raise-2 fixed inset-x-0 bottom-6 z-40 mx-auto w-[min(26rem,90%)] rounded-xl border border-edge bg-sheetsolid p-4">
          <p className="text-sm">
            Stop tracking <span className="font-medium">{deleting.title}</span>? Every tick against
            it goes too.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => {
                deleteHabit(deleting.id);
                setPendingDelete(null);
              }}
              className="rounded-lg bg-danger px-3 py-1.5 text-sm font-medium text-white transition hover:brightness-110"
            >
              Stop tracking
            </button>
            <button
              onClick={() => setPendingDelete(null)}
              className="rounded-lg border border-edge px-3 py-1.5 text-sm transition hover:bg-surface2"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** How a whole category went over the stretch being read. */
function groupRate(items: Habit[], log: TrackerLog, range: Range): { done: number; total: number } {
  const { from, to } = boundsOf(range);
  let done = 0;
  let total = 0;
  for (const habit of items) {
    const here = habitOver(log, habit, from, to);
    done += here.done;
    total += here.total;
  }
  return { done, total };
}

function HabitRow({
  habit,
  log,
  week,
  days,
  month,
  today,
  colour,
  range,
  onTick,
  onRename,
  onDelete,
}: {
  habit: Habit;
  colour: string;
  range: Range;
  log: TrackerLog;
  week: string;
  days: string[];
  month: string;
  today: string;
  onTick: (key: string, count: number) => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}) {
  const periodFor = habit.cadence === "weekly" ? week : month;
  const target = habit.cadence === "daily" ? 1 : Math.max(1, habit.target);
  const { from, to } = boundsOf(range);

  // The run and the figure beside it both cover the stretch being read, so
  // nothing on the row is measured over a window of its own.
  const run = periodsIn(habit.cadence, from, to).map((key) => metAt(log, habit, key));
  const rate = { done: run.filter(Boolean).length, total: run.length };
  const streak = streakOf(log, habit, habit.cadence === "daily" ? today || week : periodFor);

  return (
    <li className="group flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2 transition hover:bg-surface">
      <input
        value={habit.title}
        onChange={(e) => onRename(e.target.value)}
        aria-label="What it is"
        className="min-w-0 flex-1 basis-40 bg-transparent text-base text-fg outline-none"
      />

      <span className="flex shrink-0 items-center gap-3">
        {streak > 1 && (
          <span
            title={`${streak} ${habit.cadence === "daily" ? "days" : habit.cadence === "weekly" ? "weeks" : "months"} running`}
            className="flex items-center gap-1 text-xs text-accentink tabular-nums"
          >
            <Flame size={12} /> {streak}
          </span>
        )}
        {rate.total > 1 && (
          <span
            title={`${rate.done} of ${rate.total} ${
              habit.cadence === "daily" ? "days" : habit.cadence === "weekly" ? "weeks" : "months"
            } in ${RANGES.find((r) => r.id === range)?.label.toLowerCase()}`}
            className="hidden text-xs text-faint tabular-nums sm:inline"
          >
            {rate.done}/{rate.total}
          </span>
        )}

        {/* The shape of the run behind it, oldest on the left. */}
        <span className="hidden sm:flex">
          <Run marks={run} colour={colour} />
        </span>

        {habit.cadence !== "monthly" ? (
          // Seven days, whichever the cadence. A weekly target is kept by
          // the day like everything else, so its row says which days it
          // happened on and the figure beside it counts them.
          <span className="flex items-center gap-1">
            {days.map((day, i) => (
              <Cell
                key={day}
                label={`${habit.title} on ${day}`}
                on={countAt(log, habit.id, day) > 0}
                now={day === today}
                letter={DAY_INITIALS[i]}
                onClick={() => onTick(day, countAt(log, habit.id, day) > 0 ? 0 : 1)}
              />
            ))}
            {habit.cadence === "weekly" && (
              <span className="ml-1 w-9 text-right text-xs text-faint tabular-nums">
                {doneIn(log, habit, week)}/{target}
              </span>
            )}
          </span>
        ) : (
          // A month is the one thing a day cannot be pinned to: one ring,
          // filled a press at a time.
          <button
            onClick={() => {
              const count = countAt(log, habit.id, periodFor);
              onTick(periodFor, count >= target ? 0 : count + 1);
            }}
            aria-label={`${habit.title}: ${countAt(log, habit.id, periodFor)} of ${target} this month`}
            className="rounded-full transition hover:brightness-125"
          >
            <Ring
              value={countAt(log, habit.id, periodFor)}
              of={target}
              size={44}
              colour={colour}
              centre={`${countAt(log, habit.id, periodFor)}/${target}`}
            />
          </button>
        )}

        <button
          onClick={onDelete}
          aria-label={`Stop tracking ${habit.title}`}
          className="rounded-full p-1 text-transparent transition group-hover:text-faint hover:bg-dangersoft hover:!text-dangerink"
        >
          <Trash2 size={13} />
        </button>
      </span>
    </li>
  );
}

/** One box: filled or not. Everything on the page is one of these. */
function Cell({
  label,
  on,
  now,
  letter,
  onClick,
}: {
  label: string;
  on: boolean;
  now?: boolean;
  letter?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={on}
      aria-label={label}
      className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] transition ${
        on
          ? "border-transparent bg-done text-white"
          : `${now ? "border-accent text-accentink" : "border-edge2 text-faint"} hover:border-accent hover:text-accentink`
      }`}
    >
      {on ? <Check size={13} /> : letter}
    </button>
  );
}

function AddHabit({
  areas,
  onAdd,
  onCancel,
}: {
  areas: { id: string; label: string }[];
  onAdd: (habit: {
    title: string;
    cadence: Cadence;
    target: number;
    categoryId: string | null;
  }) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState("");
  const [cadence, setCadence] = useState<Cadence>("weekly");
  const [target, setTarget] = useState(1);
  const [categoryId, setCategoryId] = useState<string | null>(areas[0]?.id ?? null);

  const field =
    "rounded-lg border border-edge bg-surface px-3 py-2 text-sm text-fg outline-none focus:border-accent";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        onAdd({ title, cadence, target, categoryId });
      }}
      className="raise flex flex-wrap items-center gap-2 rounded-2xl bg-surface p-3"
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What are you keeping up?"
        className={`${field} min-w-0 flex-1 basis-48`}
      />
      <select
        value={cadence}
        onChange={(e) => setCadence(e.target.value as Cadence)}
        aria-label="How often"
        className={field}
      >
        {CADENCES.map((c) => (
          <option key={c.id} value={c.id}>
            {c.label}
          </option>
        ))}
      </select>
      {cadence !== "daily" && (
        <label className="flex items-center gap-2 text-sm text-faint">
          <input
            type="number"
            min={1}
            max={30}
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
            aria-label="How many times"
            className={`${field} w-16`}
          />
          times
        </label>
      )}
      <select
        value={categoryId ?? ""}
        onChange={(e) => setCategoryId(e.target.value || null)}
        aria-label="Which part of the plan"
        className={field}
      >
        {areas.map((a) => (
          <option key={a.id} value={a.id}>
            {a.label}
          </option>
        ))}
        <option value="">No category</option>
      </select>
      <button
        type="submit"
        className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110"
      >
        Track it
      </button>
      <button
        type="button"
        onClick={onCancel}
        aria-label="Cancel"
        className="rounded-lg p-2 text-faint transition hover:text-fg"
      >
        <X size={16} />
      </button>
    </form>
  );
}
