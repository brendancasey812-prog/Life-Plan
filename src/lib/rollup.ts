import { goalDayKey } from "./goals";
import type { GoalDays, NoteMeta } from "./types";

/** Done against owed, for one area or for a whole page. */
export interface Tally {
  done: number;
  total: number;
}

export const empty: Tally = { done: 0, total: 0 };

export function add(a: Tally, b: Tally): Tally {
  return { done: a.done + b.done, total: a.total + b.total };
}

/**
 * What a goal page says about each area of the plan. The pages are laid out
 * under the life categories, so the heading a line sits under is the area it
 * counts towards — which is what makes a written goal reportable at all,
 * rather than only the things tracked on an interval.
 *
 * A week's goal counts as done once it has been ticked on any day: the seven
 * dots record when it happened, not how many times it had to.
 */
export function pageTally(
  meta: NoteMeta | undefined,
  opts: { noteKey: string; days?: string[]; goalDays: GoalDays },
): Record<string, Tally> {
  const out: Record<string, Tally> = {};
  let heading = "";
  for (const item of meta?.outline ?? []) {
    if (item.checkable === false) {
      heading = item.text;
      continue;
    }
    const done = opts.days
      ? opts.days.some((day) => opts.goalDays[goalDayKey(opts.noteKey, item.text)]?.[day])
      : !!item.done;
    const at = out[heading] ?? { done: 0, total: 0 };
    out[heading] = { done: at.done + (done ? 1 : 0), total: at.total + 1 };
  }
  return out;
}
