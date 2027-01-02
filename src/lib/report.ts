import { iso } from "./calendarWeek";
import { periodsIn } from "./stats";
import { TRACKER_FROM, doneIn, metAt } from "./tracker";
import type { GoalDays, Habit, TrackerLog } from "./types";

/** Done against what was owed, plus the raw number of times it happened. */
export interface HabitYear {
  habit: Habit;
  /** Times it was logged across the year. */
  sessions: number;
  /** Periods where the target was reached. */
  met: number;
  /** Periods that were due — to today, not to 31 December. */
  due: number;
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * Which month of a year a tick belongs to, whatever cadence keyed it.
 *
 * A week is keyed by its Monday, and the week a year opens with can begin in
 * the December before it — that week's sessions are the year's, and they
 * belong to its January. Clamping rather than dropping them is what keeps
 * the month chart adding up to the same total as the headline; the first
 * version dropped them and the two disagreed by a week.
 */
function monthOfKey(key: string, year: number): number {
  const y = Number(key.slice(0, 4));
  if (y < year) return 0;
  if (y > year) return 11;
  return Number(key.slice(5, 7)) - 1;
}

/** The first and last day of a year that tracking actually covers. */
export function yearBounds(year: number, now = new Date()): { from: Date; to: Date } {
  const start = new Date(`${TRACKER_FROM}T00:00:00`);
  const jan = new Date(year, 0, 1);
  const dec = new Date(year, 11, 31);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return { from: jan > start ? jan : start, to: dec < today ? dec : today };
}

/** Every year the log has something in, oldest first, and always this one. */
export function yearsLogged(log: TrackerLog, now = new Date()): number[] {
  const years = new Set<number>([now.getFullYear()]);
  for (const keys of Object.values(log)) {
    for (const [key, count] of Object.entries(keys)) {
      if (count > 0) years.add(Number(key.slice(0, 4)));
    }
  }
  return [...years].filter((y) => y >= Number(TRACKER_FROM.slice(0, 4))).sort((a, b) => a - b);
}

/**
 * What was ticked on each day of a year.
 *
 * Only the things that are actually filed to a day go in here — which is now
 * nearly all of it: a daily habit's tick, a weekly one's (three trips to the
 * gym are three days), and a written goal's dot. A monthly target is the one
 * count against a stretch with no day attached to it, and putting it on the
 * first of the month would invent a day it never claimed, so those are
 * counted by month instead.
 */
export function perDay(
  log: TrackerLog,
  habits: Habit[],
  goalDays: GoalDays,
  year: number,
): Record<string, number> {
  const out: Record<string, number> = {};
  const bump = (date: string, by: number) => {
    if (date.slice(0, 4) !== String(year)) return;
    out[date] = (out[date] ?? 0) + by;
  };

  for (const habit of habits) {
    if (habit.cadence === "monthly") continue;
    for (const [key, count] of Object.entries(log[habit.id] ?? {})) {
      if (count > 0 && key.length === 10) bump(key, 1);
    }
  }
  for (const days of Object.values(goalDays)) {
    for (const [date, on] of Object.entries(days)) if (on) bump(date, 1);
  }
  return out;
}

/** The longest unbroken run of days with something on them, and the one running now. */
export function dayRuns(
  counts: Record<string, number>,
  year: number,
  now = new Date(),
): { longest: number; current: number } {
  const { from, to } = yearBounds(year, now);
  let longest = 0;
  let run = 0;
  for (let t = from.getTime(); t <= to.getTime(); t += DAY) {
    run = counts[iso(new Date(t))] ? run + 1 : 0;
    if (run > longest) longest = run;
  }
  // Today is still in progress, so an empty today does not end yesterday's run.
  const today = iso(to);
  const current = counts[today] ? run : runEndingAt(counts, new Date(to.getTime() - DAY), from);
  return { longest, current };
}

function runEndingAt(counts: Record<string, number>, at: Date, from: Date): number {
  let run = 0;
  for (let t = at.getTime(); t >= from.getTime(); t -= DAY) {
    if (!counts[iso(new Date(t))]) break;
    run++;
  }
  return run;
}

/**
 * Times something was logged, by month and by area. Every cadence counts
 * here — this is the chart that answers "how much did I actually do", where
 * the per-day grid can only answer "on which days".
 */
export function byMonthAndArea(
  log: TrackerLog,
  habits: Habit[],
  areaIds: string[],
  year: number,
  now = new Date(),
): number[][] {
  const { from, to } = yearBounds(year, now);
  const out = Array.from({ length: 12 }, () => areaIds.map(() => 0));
  for (const habit of habits) {
    const area = areaIds.indexOf(habit.categoryId ?? "");
    if (area < 0) continue;
    // The same periods the headline counts, so the columns add up to it.
    for (const key of periodsIn(habit.cadence, from, to)) {
      const count = doneIn(log, habit, key);
      if (count > 0) out[monthOfKey(key, year)][area] += count;
    }
  }
  return out;
}

/** How each tracked thing went over a year. */
export function habitsOverYear(
  log: TrackerLog,
  habits: Habit[],
  year: number,
  now = new Date(),
): HabitYear[] {
  const { from, to } = yearBounds(year, now);
  return habits
    .filter((h) => !h.archivedAt)
    .map((habit) => {
      const keys = periodsIn(habit.cadence, from, to);
      let sessions = 0;
      for (const key of keys) sessions += doneIn(log, habit, key);
      return {
        habit,
        sessions,
        met: keys.filter((key) => metAt(log, habit, key)).length,
        due: keys.length,
      };
    })
    .sort((a, b) => b.sessions - a.sessions);
}

/** Everything logged in each year, for the one chart that needs more than one. */
export function totalsByYear(
  log: TrackerLog,
  habits: Habit[],
  now = new Date(),
): { year: number; total: number }[] {
  return yearsLogged(log, now).map((year) => {
    const { from, to } = yearBounds(year, now);
    let total = 0;
    for (const habit of habits) {
      for (const key of periodsIn(habit.cadence, from, to)) total += doneIn(log, habit, key);
    }
    return { year, total };
  });
}
