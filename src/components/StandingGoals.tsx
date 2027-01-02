"use client";

import { useState } from "react";
import { Check, Plus, Repeat, Trash2 } from "lucide-react";
import { weekDays } from "@/lib/calendarWeek";
import { usePlan } from "@/lib/store";
import type { Habit } from "@/lib/types";
import { CADENCES, countAt, periodKey } from "@/lib/tracker";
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
  editing = false,
}: {
  monday: string;
  /** Set on a day's page: one box for that day, not the whole week. */
  day?: string;
  /** Turns each row into its own settings: wording, how often, how many. */
  editing?: boolean;
}) {
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const map = usePlan((s) => s.trees.map);
  const setTick = usePlan((s) => s.setTick);
  const updateHabit = usePlan((s) => s.updateHabit);
  const deleteHabit = usePlan((s) => s.deleteHabit);
  const addHabit = usePlan((s) => s.addHabit);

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
  if (!mine.length && !editing) return null;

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
              {editing ? (
                <span className="flex min-w-0 flex-1 basis-60 flex-wrap items-center gap-2">
                  <span
                    aria-hidden
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: colourOf(habit.categoryId) }}
                  />
                  <Title
                    key={`t-${habit.id}`}
                    value={habit.title}
                    onSave={(title) =>
                      title.trim() && updateHabit(habit.id, { title: title.trim() })
                    }
                  />
                  <select
                    value={habit.cadence}
                    onChange={(e) =>
                      updateHabit(habit.id, { cadence: e.target.value as Habit["cadence"] })
                    }
                    aria-label={`How often ${habit.title}`}
                    className="rounded-lg border border-edge bg-surface2 px-2 py-1 text-sm text-fg outline-none focus:border-accent"
                  >
                    {CADENCES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  {habit.cadence !== "daily" && (
                    <label className="flex items-center gap-1.5 text-sm text-faint">
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={habit.target}
                        onChange={(e) =>
                          updateHabit(habit.id, { target: Math.max(1, Number(e.target.value)) })
                        }
                        aria-label={`How many times ${habit.title}`}
                        className="w-16 rounded-lg border border-edge bg-surface2 px-2 py-1 text-sm tabular-nums text-fg outline-none focus:border-accent"
                      />
                      ×
                    </label>
                  )}
                  <select
                    value={habit.categoryId ?? ""}
                    onChange={(e) => updateHabit(habit.id, { categoryId: e.target.value || null })}
                    aria-label={`Which area ${habit.title} counts towards`}
                    className="rounded-lg border border-edge bg-surface2 px-2 py-1 text-sm text-fg outline-none focus:border-accent"
                  >
                    <option value="">Unsorted</option>
                    {areas.map((id) => (
                      <option key={id} value={id}>
                        {map.nodes[id]?.label}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => deleteHabit(habit.id)}
                    aria-label={`Remove ${habit.title}`}
                    className="rounded-full p-1.5 text-faint transition hover:bg-dangersoft hover:text-dangerink"
                  >
                    <Trash2 size={15} />
                  </button>
                </span>
              ) : (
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
              )}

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

      {editing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const field = e.currentTarget.elements.namedItem("new-habit") as HTMLInputElement;
            const title = field.value.trim();
            if (!title) return;
            addHabit({ title, cadence: "weekly", target: 1, categoryId: areas[0] ?? null });
            field.value = "";
          }}
          className="flex items-center gap-2.5 border-t border-edge py-2"
        >
          <Plus size={15} className="shrink-0 text-faint" />
          <input
            name="new-habit"
            placeholder="Add something that comes round…"
            className="min-w-0 flex-1 bg-transparent text-[1.02rem] text-fg outline-none placeholder:text-faint"
          />
        </form>
      )}
    </section>
  );
}

/**
 * A recurring goal's wording. Held locally until the field is left, so the
 * whole plan is not rewritten on every keystroke, and Escape puts it back.
 */
function Title({ value, onSave }: { value: string; onSave: (next: string) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onSave(draft)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(value);
          e.currentTarget.blur();
        }
      }}
      aria-label={`Rename ${value}`}
      // A fixed width rather than a greedy one, so every row's controls line
      // up down the page instead of starting wherever its name happens to end.
      className="w-full min-w-0 shrink rounded-lg border border-edge bg-surface2 px-2.5 py-1 text-[1.02rem] text-fg outline-none focus:border-accent sm:w-56"
    />
  );
}
