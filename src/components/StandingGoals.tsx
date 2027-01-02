"use client";

import { Check, Plus, Repeat } from "lucide-react";
import { weekDays } from "@/lib/calendarWeek";
import { usePlan } from "@/lib/store";
import { countAt, periodKey } from "@/lib/tracker";

/**
 * The goals that come round every week — a ride a week, the gym three times —
 * shown on the week's own page above the ones written for this week alone.
 *
 * They are the tracker's, not a second copy: a tick here is the same tick,
 * so the consistency reads the same whichever page it was marked on. Without
 * this the two lists would half-overlap and neither would be the answer.
 */
export function StandingGoals({
  heading,
  monday,
  day,
}: {
  heading: string | null;
  monday: string;
  /** Set on a day's page: one box for that day, not the whole week. */
  day?: string;
}) {
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const map = usePlan((s) => s.trees.map);
  const setTick = usePlan((s) => s.setTick);

  // The heading names a life category; the habits under it are that area's.
  const areaId = heading
    ? Object.values(map.nodes).find(
        (n) => n.label.trim().toLowerCase() === heading.trim().toLowerCase(),
      )?.id
    : undefined;

  const mine = habits.filter(
    (h) => !h.archivedAt && h.cadence !== "monthly" && (h.categoryId ?? null) === (areaId ?? null),
  );
  if (!mine.length) return null;

  const days = day ? [day] : weekDays(monday);

  return (
    <ul className="mb-1">
      {mine.map((habit) => {
        const week = periodKey("weekly", new Date(`${monday}T00:00:00`));
        const target = habit.cadence === "daily" ? 1 : Math.max(1, habit.target);
        const count = countAt(log, habit.id, week);

        return (
          <li
            key={habit.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-edge py-2.5 first:border-t-0"
          >
            <span className="flex min-w-0 flex-1 basis-40 items-center gap-2 text-[1.02rem]">
              <Repeat size={12} className="shrink-0 text-faint" />
              {habit.title}
              <span className="text-xs text-faint">
                every {habit.cadence === "daily" ? "day" : "week"}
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
                      className={`flex h-7 w-7 items-center justify-center rounded-full border text-[10px] transition ${
                        on
                          ? "border-transparent bg-done text-white"
                          : "border-edge2 text-faint hover:border-accent hover:text-accentink"
                      }`}
                    >
                      {on ? (
                        <Check size={13} />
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
                  className={`flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs transition ${
                    count >= target
                      ? "border-transparent bg-done text-white"
                      : "border-edge2 text-muted hover:border-accent hover:text-accentink"
                  }`}
                >
                  {count >= target ? <Check size={13} /> : <Plus size={13} />}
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
                    className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${
                      count > i
                        ? "border-transparent bg-done text-white"
                        : "border-edge2 text-transparent hover:border-accent hover:text-accent/40"
                    }`}
                  >
                    <Check size={13} />
                  </button>
                ))}
                <span className="w-10 text-xs text-faint tabular-nums">
                  {count}/{target}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
