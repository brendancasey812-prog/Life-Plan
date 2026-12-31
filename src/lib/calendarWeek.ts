/**
 * Calendar weeks, shown Sunday to Saturday — the week as a diary keeps it,
 * not the 52-cell grid, whose weeks start on whatever weekday the birth date
 * fell on. A page is still keyed by the Monday inside its week, because that
 * is how every week already written was saved and renaming them would mean
 * moving the lot; each Sunday-to-Saturday week holds exactly one Monday, so
 * the key and the week name each other.
 */

import { md, mdyLong } from "./dates";

const DAY = 24 * 60 * 60 * 1000;

/** The Monday of the week `date` falls in, as `YYYY-MM-DD`. */
export function mondayOf(date = new Date()): string {
  const at = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  // getDay() is 0 on Sunday, which belongs to the week that began six days ago.
  const back = (at.getDay() + 6) % 7;
  at.setDate(at.getDate() - back);
  return iso(at);
}

export function iso(date: Date): string {
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

export function dateOf(monday: string): Date {
  const [y, m, d] = monday.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/**
 * The Sunday a week is shown as starting on. Pages stay keyed by their
 * Monday — moving them would mean rewriting every saved week — and the
 * Sunday before that Monday opens the Sunday-to-Saturday week it sits in.
 * Every such week holds exactly one Monday, so the two name each other and
 * nothing already written has to move.
 */
export function sundayOf(monday: string): string {
  return iso(new Date(dateOf(monday).getTime() - DAY));
}

/** The seven days of a week, Sunday first. */
export function weekDays(monday: string): string[] {
  const start = dateOf(sundayOf(monday));
  return Array.from({ length: 7 }, (_, i) => iso(new Date(start.getTime() + i * DAY)));
}

/** `delta` weeks along, as a Monday. */
export function stepWeek(monday: string, delta: number): string {
  return iso(new Date(dateOf(monday).getTime() + delta * 7 * DAY));
}

/** The page behind a calendar week. Its own prefix: the grid's weeks differ. */
export const calendarWeekKey = (monday: string) => `cweek:${monday}`;

/** "10/11 – 10/17/2026". */
export function weekLabel(monday: string): string {
  const start = dateOf(sundayOf(monday));
  const end = new Date(start.getTime() + 6 * DAY);
  return `${md(start)} – ${mdyLong(end)}`;
}

/** The short form the rail carries: "10/11 – 10/17". */
export function weekShort(monday: string): string {
  const start = dateOf(sundayOf(monday));
  return `${md(start)} – ${md(new Date(start.getTime() + 6 * DAY))}`;
}
