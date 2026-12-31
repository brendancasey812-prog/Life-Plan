/**
 * Dates as numbers. "27 December – 2 January 2027" takes a moment to parse;
 * "12/27 – 1/2/27" does not. Month first, which is how the dates are read
 * where this plan is kept, and the year only where it is not obvious.
 */

/** 12/27 */
export function md(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

/** 12/27/26 */
export function mdy(date: Date): string {
  return `${md(date)}/${String(date.getFullYear()).slice(2)}`;
}

/** 12/27/2026 */
export function mdyLong(date: Date): string {
  return `${md(date)}/${date.getFullYear()}`;
}

/** The year only when it is not the one we are in. */
export function mdMaybeY(date: Date, now = new Date()): string {
  return date.getFullYear() === now.getFullYear() ? md(date) : mdy(date);
}
