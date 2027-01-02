"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, MapPin, Plus, Trash2 } from "lucide-react";
import { findTimeline } from "@/lib/goals";
import { MONTHS } from "@/lib/seed";
import { useGoHome } from "@/lib/goHome";
import { useHydrated } from "@/lib/hydrated";
import { bubbleNoteKey } from "@/lib/notes";
import { usePlan } from "@/lib/store";
import { calendarYear } from "@/lib/weeks";
import { COUNTRIES, countryById } from "@/lib/world";
import { Globe, type Mark } from "./Globe";

/**
 * Where you have been and where you are going, on a globe you can turn, with
 * the years down the side. A year holds its trips and the goals already
 * written against it, so the two are read together rather than in two places
 * that never mention each other.
 */
export function Trips() {
  const trips = usePlan((s) => s.trips);
  const addTrip = usePlan((s) => s.addTrip);
  const updateTrip = usePlan((s) => s.updateTrip);
  const deleteTrip = usePlan((s) => s.deleteTrip);
  const birthDate = usePlan((s) => s.settings.birthDate);
  const tree = usePlan((s) => s.trees.life);
  const notes = usePlan((s) => s.notes);

  const hydrated = useHydrated();
  const thisYear = hydrated ? new Date().getFullYear() : calendarYear(birthDate, 0);
  const [selected, setSelected] = useState<string | null>(null);
  const [year, setYear] = useState(thisYear);
  const [label, setLabel] = useState("");
  const [month, setMonth] = useState<number | "">("");
  const [been, setBeen] = useState(false);

  // The year is only knowable in the browser — this is a static export, so
  // the first render has to guess, and the guess has to be corrected once
  // the real date is in hand or every trip would be filed under a birth year.
  const [dated, setDated] = useState(false);
  if (hydrated && !dated) {
    setDated(true);
    setYear(thisYear);
  }

  useGoHome("/trips", () => {
    setSelected(null);
    setLabel("");
  });

  // A country is filled if you have been, outlined if it is still a plan.
  const markOf = useCallback(
    (id: string): Mark => {
      const here = trips.filter((t) => t.countryId === id);
      if (!here.length) return null;
      return here.some((t) => t.done) ? "been" : "planned";
    },
    [trips],
  );

  const chosen = countryById(selected);

  // Every year that has something in it, newest first, with whatever the
  // Life Plan already says about that year beside its trips.
  const years = useMemo(() => {
    const born = calendarYear(birthDate, 0);
    const byYear = new Map<number, typeof trips>();
    for (const trip of trips) {
      byYear.set(trip.year, [...(byYear.get(trip.year) ?? []), trip]);
    }
    return [...byYear.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([y, list]) => {
        const found = findTimeline(tree, y - born);
        const meta = found.yearId ? notes[bubbleNoteKey("life", found.yearId)] : undefined;
        return {
          year: y,
          trips: list.sort(
            (a, b) => (a.month ?? 99) - (b.month ?? 99) || a.createdAt - b.createdAt,
          ),
          goals: (meta?.outline ?? []).filter((i) => i.checkable !== false).slice(0, 4),
        };
      });
  }, [trips, tree, notes, birthDate]);

  const been_count = trips.filter((t) => t.done).length;
  const planned = trips.length - been_count;
  const countries = new Set(trips.filter((t) => t.done).map((t) => t.countryId)).size;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl px-5 py-7 sm:px-9">
        <p className="eyebrow">Trips</p>
        <h1 className="display mt-1 text-[1.9rem] leading-tight sm:text-[2.4rem]">
          {countries ? (
            <>
              <span className="tabular-nums">{countries}</span>{" "}
              {countries === 1 ? "country" : "countries"}, so far
            </>
          ) : (
            "Where you are going"
          )}
        </h1>
        <p className="mt-2 text-sm text-faint">
          Turn the globe and pick a place. {planned > 0 && `${planned} still to come.`}
        </p>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1.1fr_1fr]">
          <div className="relative aspect-square w-full max-w-[34rem] self-start">
            <Globe markOf={markOf} selected={selected} onSelect={setSelected} />
          </div>

          <div className="min-w-0">
            {/* What you picked, and what to say about it. */}
            <div className="border-b border-edge pb-5">
              {chosen ? (
                <>
                  <h2 className="display text-[1.4rem]">{chosen.name}</h2>
                  <form
                    className="mt-3 flex flex-wrap items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      addTrip({
                        countryId: chosen.id,
                        year,
                        month: month === "" ? undefined : month,
                        label,
                        done: been,
                      });
                      setLabel("");
                      setMonth("");
                      (
                        e.currentTarget.elements.namedItem("trip-label") as HTMLInputElement
                      )?.focus();
                    }}
                  >
                    <input
                      name="trip-label"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="What for? (optional)"
                      className="min-w-0 flex-1 basis-44 rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
                    />
                    <select
                      value={month}
                      onChange={(e) =>
                        setMonth(e.target.value === "" ? "" : Number(e.target.value))
                      }
                      aria-label="Which month"
                      className="rounded-lg border border-edge bg-surface px-2.5 py-2 text-sm text-fg outline-none focus:border-accent"
                    >
                      <option value="">Month…</option>
                      {MONTHS.map((name, i) => (
                        <option key={name} value={i}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      value={year}
                      min={1900}
                      max={2200}
                      onChange={(e) => setYear(Number(e.target.value))}
                      aria-label="Which year"
                      className="w-24 rounded-lg border border-edge bg-surface px-3 py-2 text-sm tabular-nums outline-none focus:border-accent"
                    />
                    {/* Two choices, both always showing which one is on: a
                        single button that says "Planned" reads as a label
                        rather than as the thing you press to change it. */}
                    <span className="flex items-center rounded-full border border-edge p-0.5">
                      {[
                        { on: false, label: "Planned" },
                        { on: true, label: "Been" },
                      ].map((choice) => (
                        <button
                          key={choice.label}
                          type="button"
                          onClick={() => setBeen(choice.on)}
                          aria-pressed={been === choice.on}
                          className={`rounded-full px-3 py-1.5 text-sm transition ${
                            been === choice.on
                              ? "bg-accentsoft font-medium text-accentink"
                              : "text-faint hover:text-fg"
                          }`}
                        >
                          {choice.label}
                        </button>
                      ))}
                    </span>
                    <button
                      type="submit"
                      className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110"
                    >
                      <Plus size={15} /> Add
                    </button>
                  </form>
                </>
              ) : (
                <p className="text-sm text-faint">
                  Nothing picked. Turn the globe and tap a country — or choose one here.
                </p>
              )}

              {/* The globe is a nice way in, not the only one. */}
              <label className="mt-3 flex items-center gap-2 text-xs text-faint">
                Jump to
                <select
                  value={selected ?? ""}
                  onChange={(e) => setSelected(e.target.value || null)}
                  className="rounded-lg border border-edge bg-surface px-2 py-1.5 text-sm text-fg outline-none focus:border-accent"
                >
                  <option value="">a country…</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {years.length === 0 ? (
              <p className="py-10 text-sm text-faint">
                Nothing yet. The first one you add starts the list.
              </p>
            ) : (
              <ul className="mt-5 space-y-7">
                {years.map(({ year: y, trips: list, goals }) => (
                  <li key={y}>
                    <div className="flex items-baseline gap-3">
                      <h3 className="display text-[1.3rem] tabular-nums">{y}</h3>
                      <span className="h-px flex-1 bg-edge" />
                      {y === thisYear && <span className="eyebrow text-accentink">This year</span>}
                    </div>

                    <ul className="mt-2.5 space-y-1.5">
                      {list.map((trip) => (
                        <li key={trip.id} className="group flex items-center gap-2.5">
                          <button
                            onClick={() => updateTrip(trip.id, { done: !trip.done })}
                            aria-pressed={trip.done}
                            aria-label={`${trip.done ? "Not been to" : "Been to"} ${countryById(trip.countryId)?.name}`}
                            className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
                              trip.done
                                ? "border-transparent bg-accent text-white"
                                : "border-dashed border-accent text-transparent hover:text-accent/40"
                            }`}
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={() => setSelected(trip.countryId)}
                            className="min-w-0 truncate text-left text-base text-fg transition hover:text-accentink"
                          >
                            {countryById(trip.countryId)?.name ?? "Somewhere"}
                          </button>
                          {trip.month !== undefined && (
                            <span className="shrink-0 text-sm text-faint">
                              {MONTHS[trip.month]}
                            </span>
                          )}
                          {trip.label && (
                            <span className="min-w-0 flex-1 truncate text-sm text-faint">
                              {trip.label}
                            </span>
                          )}
                          <button
                            onClick={() => deleteTrip(trip.id)}
                            aria-label="Remove this trip"
                            className="ml-auto rounded-full p-1 text-transparent transition group-hover:text-faint hover:bg-dangersoft hover:!text-dangerink"
                          >
                            <Trash2 size={13} />
                          </button>
                        </li>
                      ))}
                    </ul>

                    {/* What the plan already says about the same year. */}
                    {goals.length > 0 && (
                      <div className="mt-2.5 border-l border-edge pl-3">
                        <Link
                          href="/year"
                          className="flex items-center gap-1 text-xs text-faint transition hover:text-fg"
                        >
                          That year&rsquo;s goals <ArrowUpRight size={12} />
                        </Link>
                        <ul className="mt-1 space-y-0.5">
                          {goals.map((goal, i) => (
                            <li
                              key={i}
                              className={`truncate text-sm ${goal.done ? "text-faint line-through" : "text-muted"}`}
                            >
                              {goal.text}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {trips.length === 0 && (
          <p className="mt-8 flex items-center gap-2 text-sm text-faint">
            <MapPin size={14} /> Tap a country on the globe to start.
          </p>
        )}
      </div>
    </div>
  );
}
