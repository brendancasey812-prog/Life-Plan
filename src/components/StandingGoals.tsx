"use client";

import { Check, Plus, Repeat } from "lucide-react";
import { weekDays } from "@/lib/calendarWeek";
import { usePlan } from "@/lib/store";
import { countAt, periodKey } from "@/lib/tracker";
import { areaColour } from "./Dial";

/**
 * The goals that come round every week — a hike a week, the gym three times —
 * gathered into one bucket of their own at the top of the page, above the
 * five categories.
 *
 * They used to sit inside each category, which left no category empty and so
 * nowhere that plainly belonged to this week alone. Recurring work is a
 * different kind of thing from "what am I doing this week": it is the same
 * every week by definition. Its colour dot still says which area it counts
 * towards, so nothing is lost by moving it out.
 *
 * These are the tracker's rows, not a second copy: a tick here is the same
 * tick, so consistency reads the same whichever page it was marked on.
 */
export function StandingGoals({
  monday,
  day,
}: {
  monday: string;
  /** Set on a day's page: one box for that day, not the whole week. */
  day?: string;
}) {
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const map = usePlan((s) => s.trees.map);
  const setTick = usePlan((s) => s.setTick);

  // Areas in the order the tree holds them, so a habit's dot is the same
  // colour here as its category's heading below and its ring on the Overview.
  const areas = map.nodes[map.rootId]?.childIds ?? [];
  const colourOf = (categoryId?: string | null) => {
    const at = categoryId ? areas.indexOf(categoryId) : -1;
    return at >= 0 ? areaColour(at) : "var(--faint)";
  };
  const nameOf = (categoryId?: string | null) =>
    (categoryId && map.nodes[categoryId]?.label) || "Unsorted";

  const mine = habits
    .filter((h) => !h.archivedAt && h.cadence !== "monthly")
    .sort((a, b) => {
      const byArea = areas.indexOf(a.categoryId ?? "") - areas.indexOf(b.categoryId ?? "");
      return byArea !== 0 ? byArea : a.title.localeCompare(b.title);
    });
  if (!mine.length) return null;

  const days = day ? [day] : weekDays(monday);

  return (
    <section className="mb-7">
      <div className="mb-2.5 flex items-baseline gap-2.5">
        <Repeat size={13} className="shrink-0 translate-y-px text-faint" />
        <h2 className="display text-[1.15rem]">Recurring</h2>
        <span className="h-px flex-1 bg-edge" />
        <span className="text-sm text-faint">every {day ? "day" : "week"}</span>
      </div>

      <ul>
        {mine.map((habit) => {
          const week = periodKey("weekly", new Date(`${monday}T00:00:00`));
          const target = habit.cadence === "daily" ? 1 : Math.max(1, habit.target);
          const count = countAt(log, habit.id, week);

          return (
            <li
              key={habit.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-edge py-2.5 first:border-t-0"
            >
              <span className="flex min-w-0 flex-1 basis-40 items-center gap-2.5 text-[1.08rem]">
                <span
                  aria-hidden
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: colourOf(habit.categoryId) }}
                />
                {habit.title}
                <span className="text-sm text-faint">
                  {nameOf(habit.categoryId)}
                  {habit.cadence !== "daily" && target > 1 ? ` · ${target}×` : ""}
                </span>
              </span>

              {habit.cadence === "daily" ? (
                <span className="flex shrink-0 items-center gap-1.5">
                  {days.map((day) => {
                    const on = countAt(log, habit.id, day) > 0;
                    return (
                      <button
                        key={day}
                        onClick={() => setTick(habit.id, day, on ? 0 : 1)}
                        aria-pressed={on}
                        aria-label={`${habit.title} on ${day}`}
                        className={`flex h-8 w-8 items-center justify-center rounded-full border text-[11px] transition ${
                          on
                            ? "border-transparent bg-done text-white"
                            : "border-edge2 text-faint hover:border-accent hover:text-accentink"
                        }`}
                      >
                        {on ? (
                          <Check size={14} />
                        ) : (
                          new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
                            weekday: "narrow",
                          })
                        )}
                      </button>
                    );
                  })}
                </span>
              ) : day ? (
                // A weekly target on a single day: one press logs one of them
                // against the week this day belongs to.
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => setTick(habit.id, week, count >= target ? 0 : count + 1)}
                    aria-label={`Log one ${habit.title} · ${count} of ${target} this week`}
                    className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition ${
                      count >= target
                        ? "border-transparent bg-done text-white"
                        : "border-edge2 text-muted hover:border-accent hover:text-accentink"
                    }`}
                  >
                    {count >= target ? <Check size={14} /> : <Plus size={14} />}
                    <span className="tabular-nums">
                      {count}/{target} this week
                    </span>
                  </button>
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-1.5">
                  {Array.from({ length: target }, (_, i) => (
                    <button
                      key={i}
                      onClick={() => setTick(habit.id, week, count > i ? i : i + 1)}
                      aria-pressed={count > i}
                      aria-label={`${habit.title}, ${i + 1} of ${target}`}
                      className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
                        count > i
                          ? "border-transparent bg-done text-white"
                          : "border-edge2 text-transparent hover:border-accent hover:text-accent/40"
                      }`}
                    >
                      <Check size={14} />
                    </button>
                  ))}
                  <span className="w-10 text-sm text-faint tabular-nums">
                    {count}/{target}
                  </span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
