"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { iso } from "@/lib/calendarWeek";
import { useHydrated } from "@/lib/hydrated";
import {
  byMonthAndArea,
  dayRuns,
  habitsOverYear,
  perDay,
  totalsByYear,
  yearsLogged,
} from "@/lib/report";
import { MONTHS } from "@/lib/seed";
import { usePlan } from "@/lib/store";
import { TRACKER_FROM } from "@/lib/tracker";
import { areaColour } from "./Dial";
import {
  Columns,
  DataTable,
  Figure,
  HeatYear,
  Hero,
  Legend,
  MeterList,
  StackedColumns,
  StatTile,
} from "./charts";

/**
 * The year as a picture rather than a list of ticks.
 *
 * The tracker answers "did I do it today". This answers the questions a year
 * of ticking is for: how often, in which months, which areas got the time,
 * and whether any of it is holding up. Every figure here is counted from the
 * ticks themselves — nothing is typed in twice, and nothing is estimated.
 */
export function Report() {
  const hydrated = useHydrated();
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const goalDays = usePlan((s) => s.goalDays);
  const map = usePlan((s) => s.trees.map);

  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);

  const areas = useMemo(
    () =>
      (map.nodes[map.rootId]?.childIds ?? [])
        .map((id) => map.nodes[id])
        .filter(Boolean)
        .map((node, i) => ({ id: node.id, label: node.label, colour: areaColour(i) })),
    [map],
  );

  const live = habits.filter((h) => !h.archivedAt);

  const counts = useMemo(
    () => (hydrated ? perDay(log, live, goalDays, year) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hydrated, log, habits, goalDays, year],
  );
  const runs = useMemo(() => dayRuns(counts, year), [counts, year]);
  const months = useMemo(
    () =>
      hydrated
        ? byMonthAndArea(
            log,
            live,
            areas.map((a) => a.id),
            year,
          )
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hydrated, log, habits, areas, year],
  );
  const rows = useMemo(
    () => (hydrated ? habitsOverYear(log, live, year) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hydrated, log, habits, year],
  );
  const years = useMemo(
    () => (hydrated ? totalsByYear(log, live) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hydrated, log, habits],
  );

  const first = Number(TRACKER_FROM.slice(0, 4));
  const logged = hydrated ? yearsLogged(log) : [thisYear];
  const last = Math.max(thisYear, ...logged);

  const sessions = rows.reduce((n, r) => n + r.sessions, 0);
  const ticked = Object.values(counts).filter((n) => n > 0).length;
  const met = rows.reduce((n, r) => n + r.met, 0);
  const due = rows.reduce((n, r) => n + r.due, 0);
  const short = MONTHS.map((m) => m.slice(0, 3));

  if (!hydrated) {
    return <div className="h-full" aria-busy />;
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl px-5 py-7 sm:px-9">
        {/* One filter row, above everything it scopes. */}
        <p className="eyebrow">Report</p>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="display text-[1.9rem] leading-none sm:text-[2.4rem]">{year}</h1>
          <span className="flex items-center gap-1">
            <button
              onClick={() => setYear((y) => Math.max(first, y - 1))}
              disabled={year <= first}
              aria-label="The year before"
              className="rounded-full border border-edge p-1.5 text-muted transition hover:bg-surface2 hover:text-fg disabled:opacity-30"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => setYear((y) => Math.min(last, y + 1))}
              disabled={year >= last}
              aria-label="The year after"
              className="rounded-full border border-edge p-1.5 text-muted transition hover:bg-surface2 hover:text-fg disabled:opacity-30"
            >
              <ChevronRight size={16} />
            </button>
          </span>
          {year !== thisYear && (
            <button
              onClick={() => setYear(thisYear)}
              className="flex items-center gap-1.5 rounded-full border border-edge px-3 py-1 text-xs text-muted transition hover:bg-surface2 hover:text-fg"
            >
              <RotateCcw size={12} /> This year
            </button>
          )}
        </div>

        <div className="mt-7 flex flex-col gap-5">
          {/* The headline, and the four numbers under it. */}
          <section className="grid gap-6 rounded-2xl bg-surface p-5 raise sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:items-center">
            <Hero
              value={sessions.toLocaleString()}
              label={`times logged in ${year}${year === thisYear ? " so far" : ""}`}
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile label="Days ticked" value={String(ticked)} note="at least one thing" />
              <StatTile label="Longest run" value={`${runs.longest}d`} note="days in a row" />
              <StatTile label="Running now" value={`${runs.current}d`} note="unbroken to today" />
              <StatTile
                label="Kept"
                value={due ? `${Math.round((met / due) * 100)}%` : "—"}
                note={due ? `${met} of ${due} due` : "nothing due yet"}
              />
            </div>
          </section>

          <Figure
            title={`Every day of ${year}`}
            caption="A cell a day, darker where more was ticked — shaded against the best day of the year, so a kept year does not read as a flat one. A monthly target is the one thing with no day attached to it, so it is counted by month below rather than put on a first of the month it never claimed."
            table={
              <DataTable
                head={["Month", "Days ticked", "Things ticked"]}
                body={MONTHS.map((name, m) => {
                  const mine = Object.entries(counts).filter(
                    (e) => Number(e[0].slice(5, 7)) - 1 === m,
                  );
                  return [
                    name,
                    mine.filter(([, n]) => n > 0).length,
                    mine.reduce((n, [, v]) => n + v, 0),
                  ];
                })}
              />
            }
          >
            <HeatYear year={year} counts={counts} today={iso(new Date())} />
          </Figure>

          <Figure
            title="Month by month"
            caption="Everything logged, stacked by the area it counts towards — so a month is both how much and what kind."
            legend={<Legend items={areas} />}
            table={
              <DataTable
                head={["Month", ...areas.map((a) => a.label), "Total"]}
                body={months.map((row, m) => [MONTHS[m], ...row, row.reduce((a, b) => a + b, 0)])}
              />
            }
          >
            <StackedColumns labels={short} series={areas} rows={months} unit="times" />
          </Figure>

          <Figure
            title="Each thing you track"
            caption="How often each one met its target, against the times it was due. A bar is how well it is holding up, not how much of it there is."
            table={
              <DataTable
                head={["What", "Every", "Times logged", "Met", "Due", "Kept"]}
                body={rows.map((r) => [
                  r.habit.title,
                  r.habit.cadence === "daily"
                    ? "day"
                    : r.habit.cadence === "weekly"
                      ? "week"
                      : "month",
                  r.sessions,
                  r.met,
                  r.due,
                  r.due ? `${Math.round((r.met / r.due) * 100)}%` : "—",
                ])}
              />
            }
          >
            {rows.length ? (
              <MeterList
                rows={rows.map((r) => {
                  const at = areas.findIndex((a) => a.id === r.habit.categoryId);
                  const every =
                    r.habit.cadence === "daily"
                      ? "every day"
                      : r.habit.cadence === "weekly"
                        ? `every week${r.habit.target > 1 ? ` · ${r.habit.target}×` : ""}`
                        : "every month";
                  return {
                    label: r.habit.title,
                    note: `${every} · ${at >= 0 ? areas[at].label : "unsorted"}`,
                    figure: r.due
                      ? `${r.met}/${r.due} · ${Math.round((r.met / r.due) * 100)}%`
                      : "—",
                    of: r.due ? r.met / r.due : 0,
                    colour: at >= 0 ? areas[at].colour : "var(--faint)",
                  };
                })}
              />
            ) : (
              <p className="text-sm text-faint">
                Nothing tracked yet. Add something on the Tracker and it will be counted here.
              </p>
            )}
          </Figure>

          <Figure
            title="Year on year"
            caption="Everything logged, one bar a year."
            table={
              years.length > 1 ? (
                <DataTable
                  head={["Year", "Times logged"]}
                  body={years.map((y) => [String(y.year), y.total])}
                />
              ) : undefined
            }
          >
            {years.length > 1 ? (
              <Columns
                rows={years.map((y) => ({ label: String(y.year), value: y.total }))}
                unit="times"
              />
            ) : (
              <p className="text-sm text-faint">
                One year so far, and a single bar compares nothing. This fills in from {first + 1},
                when there is a year to hold {year} against.
              </p>
            )}
          </Figure>
        </div>
      </div>
    </div>
  );
}
