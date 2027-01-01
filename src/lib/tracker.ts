import { iso, mondayOf, sundayOf } from "./calendarWeek";
import { md, mdyLong } from "./dates";
import { MONTHS } from "./seed";
import type { Cadence, Habit, TrackerLog } from "./types";

/**
 * Tracking starts at the beginning of 2027 — there is no point offering to
 * tick a box for a week that had already gone by when the tracker was built.
 */
export const TRACKER_FROM = "2027-01-01";

export const CADENCES: { id: Cadence; label: string; each: string }[] = [
  { id: "daily", label: "Every day", each: "day" },
  { id: "weekly", label: "Every week", each: "week" },
  { id: "monthly", label: "Every month", each: "month" },
];

/** The stretch of time a tick belongs to, as the key the log is kept under. */
export function periodKey(cadence: Cadence, date: Date | string): string {
  const d = typeof date === "string" ? new Date(`${date}T00:00:00`) : date;
  if (cadence === "daily") return iso(d);
  if (cadence === "weekly") return mondayOf(d);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Steps a period key `delta` periods back or forward. */
export function stepPeriod(cadence: Cadence, key: string, delta: number): string {
  if (cadence === "monthly") {
    const [y, m] = key.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return periodKey("monthly", d);
  }
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + delta * (cadence === "weekly" ? 7 : 1));
  return periodKey(cadence, d);
}

/** The seven dates of a week, Sunday first. */
export function daysOf(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${sundayOf(monday)}T00:00:00`);
    d.setDate(d.getDate() + i);
    return iso(d);
  });
}

/** How many times a habit was done in the period a key names. */
export function countAt(log: TrackerLog, habitId: string, key: string): number {
  return log[habitId]?.[key] ?? 0;
}

/** Whether a habit met its target in that period. */
export function metAt(log: TrackerLog, habit: Habit, key: string): boolean {
  return countAt(log, habit.id, key) >= Math.max(1, habit.target);
}

/** The period a key names, written out for a person. */
export function periodLabel(cadence: Cadence, key: string): string {
  if (cadence === "monthly") {
    const [y, m] = key.split("-").map(Number);
    // A month is called by its name. Numbers are for dates — a day you have
    // to pick out of a line of them — and "12/2026" is not easier to read
    // than "December 2026", it is only shorter.
    return `${MONTHS[m - 1]} ${y}`;
  }
  const d = new Date(`${key}T00:00:00`);
  if (cadence === "daily") {
    return `${d.toLocaleDateString(undefined, { weekday: "long" })} ${mdyLong(d)}`;
  }
  // Weeks are shown Sunday to Saturday, the same as the weekly goals page,
  // though they are still keyed by the Monday inside them.
  const start = new Date(`${sundayOf(key)}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  return `${md(start)} – ${mdyLong(end)}`;
}

/** Whether a period began before tracking did, so it cannot be ticked. */
export function beforeStart(cadence: Cadence, key: string): boolean {
  const first = periodKey(cadence, TRACKER_FROM);
  return key < first;
}

/**
 * The keys of the `count` periods ending at `key`, oldest first, stopping
 * where tracking began — a rate over periods that never existed would read
 * as failure rather than as nothing to say.
 */
export function windowOf(cadence: Cadence, key: string, count: number): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const k = stepPeriod(cadence, key, -i);
    if (!beforeStart(cadence, k)) keys.push(k);
  }
  return keys;
}

/**
 * How many of the last `count` periods met the target, and how many of them
 * there were to meet. The period in progress is included: a week half gone
 * with the target already met is a week met.
 */
export function rateOf(
  log: TrackerLog,
  habit: Habit,
  key: string,
  count: number,
): { met: number; of: number } {
  const keys = windowOf(habit.cadence, key, count);
  return { met: keys.filter((k) => metAt(log, habit, k)).length, of: keys.length };
}

/**
 * Periods met in an unbroken run ending at `key`. The period in progress does
 * not break a streak while it is still running — only a finished one that was
 * missed does — so a run does not appear to end every morning.
 */
export function streakOf(log: TrackerLog, habit: Habit, key: string): number {
  let run = 0;
  let at = metAt(log, habit, key) ? key : stepPeriod(habit.cadence, key, -1);
  while (!beforeStart(habit.cadence, at) && metAt(log, habit, at)) {
    run++;
    at = stepPeriod(habit.cadence, at, -1);
  }
  return run;
}

/** Everything tracked under one category, in the order it was added. */
export function byCategory(habits: Habit[], categoryId: string | null): Habit[] {
  return habits.filter((h) => !h.archivedAt && (h.categoryId ?? null) === categoryId);
}

/**
 * How a whole category is going: every tick owed across its habits over the
 * last `count` periods, against every tick made.
 */
export function categoryRate(
  log: TrackerLog,
  habits: Habit[],
  today: Date,
  count: number,
): { met: number; of: number } {
  let met = 0;
  let of = 0;
  for (const habit of habits) {
    const here = rateOf(log, habit, periodKey(habit.cadence, today), count);
    met += here.met;
    of += here.of;
  }
  return { met, of };
}
