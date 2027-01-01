import { iso, mondayOf, sundayOf } from "./calendarWeek";
import { TRACKER_FROM, beforeStart, metAt, periodKey } from "./tracker";
import type { Cadence, Habit, TrackerLog } from "./types";

/** The stretch a reading covers. */
export type Range = "week" | "month" | "year" | "all";

export const RANGES: { id: Range; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "year", label: "This year" },
  { id: "all", label: "All time" },
];

const DAY = 24 * 60 * 60 * 1000;

/**
 * The stretch a reading covers, ending today rather than at the end of the
 * calendar period. A year counted to 31 December would read near zero every
 * January — fifty-one weeks of "missed" that have not happened yet. What is
 * wanted is how it has gone so far, so the end is clamped to today.
 *
 * A week runs Sunday to Saturday, the same as everywhere else; a month and a
 * year are the calendar's own.
 */
export function boundsOf(range: Range, now = new Date()): { from: Date; to: Date } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const from =
    range === "week"
      ? new Date(`${sundayOf(mondayOf(today))}T00:00:00`)
      : range === "month"
        ? new Date(today.getFullYear(), today.getMonth(), 1)
        : range === "year"
          ? new Date(today.getFullYear(), 0, 1)
          : // All of it, which begins where tracking does.
            new Date(`${TRACKER_FROM}T00:00:00`);
  return { from, to: today };
}

/**
 * Every period of a cadence that begins inside a range. A monthly thing owes
 * nothing to a single week, and that is the point: a week's reading should
 * not be dragged down by a target that was never due inside it.
 */
export function periodsIn(cadence: Cadence, from: Date, to: Date): string[] {
  const keys: string[] = [];
  if (cadence === "daily") {
    for (let t = from.getTime(); t <= to.getTime(); t += DAY) keys.push(iso(new Date(t)));
  } else if (cadence === "weekly") {
    // A week counts when the week as it is shown — Sunday to Saturday —
    // overlaps the range, not only when its Monday falls inside it: on the
    // first of a month the week already running is the week you are in.
    // A week keyed Monday M is shown as Sunday M-1 to Saturday M+5, so it
    // overlaps when M-1 is not past the end and M+5 is not before the start.
    for (let t = from.getTime() - 5 * DAY; t <= to.getTime() + DAY; t += DAY) {
      const day = new Date(t);
      if (day.getDay() === 1) keys.push(iso(day));
    }
  } else {
    for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
      const day = new Date(t);
      if (day.getDate() === 1) keys.push(periodKey("monthly", day));
    }
  }
  return keys.filter((key) => !beforeStart(cadence, key));
}

/** Every date inside a range — the day pages it covers. */
export function daysIn(from: Date, to: Date): string[] {
  return periodsIn("daily", from, to);
}

/** Mondays inside a range — the weekly goal pages it covers. */
export function weeksIn(from: Date, to: Date): string[] {
  return periodsIn("weekly", from, to);
}

/** Months inside a range, as `{ year, month }`, for the pages behind them. */
export function monthsIn(from: Date, to: Date): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = [];
  const at = new Date(from.getFullYear(), from.getMonth(), 1);
  while (at <= to) {
    if (at >= new Date(from.getFullYear(), from.getMonth(), 1)) {
      out.push({ year: at.getFullYear(), month: at.getMonth() });
    }
    at.setMonth(at.getMonth() + 1);
  }
  // Only months that actually begin inside the range, so a week in the middle
  // of a month does not claim the whole month's goals.
  return out.filter((m) => new Date(m.year, m.month, 1) >= from);
}

/** How a habit did over a range: periods met, against periods that were due. */
export function habitOver(
  log: TrackerLog,
  habit: Habit,
  from: Date,
  to: Date,
): { done: number; total: number } {
  const keys = periodsIn(habit.cadence, from, to);
  return { done: keys.filter((key) => metAt(log, habit, key)).length, total: keys.length };
}

export { TRACKER_FROM };
