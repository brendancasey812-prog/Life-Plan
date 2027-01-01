"use client";

import { useMemo } from "react";
import { calendarWeekKey, weekDays } from "./calendarWeek";
import { findTimeline } from "./goals";
import { useHydrated } from "./hydrated";
import { bubbleNoteKey, dayNoteKey } from "./notes";
import { add, empty, pageTally, type Tally } from "./rollup";
import { usePlan } from "./store";
import { boundsOf, daysIn, habitOver, monthsIn, weeksIn, type Range } from "./stats";
import { calendarYear } from "./weeks";

export interface Area extends Tally {
  id: string;
  label: string;
  /** How many things are tracked on an interval under it. */
  tracked: number;
}

export type { Range };

/**
 * How each area of the plan is actually going over a chosen stretch — the one answer, so the
 * Overview's rings and the Life Categories tiles cannot disagree about the
 * same category.
 *
 * It counts both halves of what the plan holds: the things tracked on an
 * interval, and the goals written for this week, this month and this year
 * under that area's heading. A reading that knew only about the tracker
 * would say 100% on a week whose written goals had all been missed.
 */
export function useAreas(range: Range = "week"): Area[] {
  const hydrated = useHydrated();
  const map = usePlan((s) => s.trees.map);
  const life = usePlan((s) => s.trees.life);
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const goalDays = usePlan((s) => s.goalDays);
  const notes = usePlan((s) => s.notes);
  const birthDate = usePlan((s) => s.settings.birthDate);

  return useMemo(() => {
    if (!hydrated) return [];
    const { from, to } = boundsOf(range);
    const born = calendarYear(birthDate, 0);
    const pageOf = (id: string | null) => (id ? notes[bubbleNoteKey("life", id)] : undefined);

    // Everything written for the stretch being read: each weekly page it
    // covers, each monthly one, and the year's when a whole year is in view.
    const written = [
      // Each day in the stretch, then each week, month and the year.
      ...daysIn(from, to).map((date) =>
        pageTally(notes[dayNoteKey(date)], { noteKey: "", goalDays }),
      ),
      ...weeksIn(from, to).map((monday) => {
        const key = calendarWeekKey(monday);
        return pageTally(notes[key], { noteKey: key, days: weekDays(monday), goalDays });
      }),
      ...monthsIn(from, to).map(({ year, month }) =>
        pageTally(pageOf(findTimeline(life, year - born, month).monthId), {
          noteKey: "",
          goalDays,
        }),
      ),
      ...(range === "year"
        ? [
            pageTally(pageOf(findTimeline(life, from.getFullYear() - born).yearId), {
              noteKey: "",
              goalDays,
            }),
          ]
        : []),
    ];

    const root = map.nodes[map.rootId];
    return (root?.childIds ?? [])
      .map((id) => map.nodes[id])
      .filter(Boolean)
      .map((area) => {
        const mine = habits.filter((h) => !h.archivedAt && h.categoryId === area.id);
        let sum = empty;
        for (const habit of mine) sum = add(sum, habitOver(log, habit, from, to));
        for (const page of written) sum = add(sum, page[area.label] ?? empty);
        return { id: area.id, label: area.label, tracked: mine.length, ...sum };
      });
  }, [hydrated, range, map, life, habits, log, goalDays, notes, birthDate]);
}
