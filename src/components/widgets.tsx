"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BellRing,
  Check,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  Cake,
  Compass,
  Flag,
  History,
  ImageIcon,
  NotebookPen,
  PenLine,
  Sparkles,
  Target,
  Repeat,
  Sun,
} from "lucide-react";
import { planetStyle } from "@/lib/planet";
import { calendarWeekKey, mondayOf, weekDays, weekShort } from "@/lib/calendarWeek";
import { GoalList } from "./GoalList";
import { dayNoteKey } from "@/lib/notes";
import { iso } from "@/lib/calendarWeek";
import { goalNoteKey } from "@/lib/house";
import { byDue, daysUntil, dueLabel, reminderTitle, type DueTone } from "@/lib/reminders";
import { md } from "@/lib/dates";
import { countAt, doneIn, periodKey, streakOf } from "@/lib/tracker";
import { OutlineList } from "./OutlineList";
import { WeeklyGoals } from "./WeeklyGoals";
import { useHydrated } from "@/lib/hydrated";
import { byTargetAge, usePlan } from "@/lib/store";
import type { NoteMeta, WidgetKind } from "@/lib/types";
import { useGoalPage, type Scope } from "@/lib/useGoalPage";
import { WEEKS_PER_YEAR, calendarYear, currentCell, weeksLived } from "@/lib/weeks";

export const WIDGETS: Record<WidgetKind, { label: string; hint: string; icon: typeof Cake }> = {
  age: { label: "Age", hint: "How far through the year you are", icon: Cake },
  date: { label: "Month & year", hint: "Today, at a glance", icon: CalendarDays },
  yearGoals: { label: "Yearly goals", hint: "The year you are on", icon: Target },
  monthGoals: { label: "Monthly goals", hint: "The month you are on", icon: CalendarDays },
  lastYearGoals: { label: "Last year", hint: "The year before that one", icon: History },
  lastMonthGoals: { label: "Last month", hint: "The month before that one", icon: History },
  weekGoals: { label: "Weekly goals", hint: "The week you are on", icon: CalendarRange },
  scratch: { label: "Notepad", hint: "Somewhere to write a thing down", icon: PenLine },
  weeklyGoals: {
    label: "Every week",
    hint: "The standing list, every week",
    icon: CalendarCheck,
  },
  lifeGoals: { label: "Life goals", hint: "What should be true by when", icon: Flag },
  weeks: { label: "Weeks lived", hint: "The 100-year grid, in one bar", icon: CalendarRange },
  bubbles: { label: "Life Plan", hint: "Into the decades", icon: Sparkles },
  lifeMap: { label: "Life Categories", hint: "What you build your life around", icon: Compass },
  recentNotes: { label: "Recent pages", hint: "What you wrote last", icon: NotebookPen },
  reminders: { label: "Reminders", hint: "What is due, soonest first", icon: BellRing },
  dayGoals: { label: "Today", hint: "What today is for", icon: Sun },
  tracker: { label: "Tracker", hint: "What you keep up, and whether you did", icon: Repeat },
};

export function WidgetBody({ kind, id }: { kind: WidgetKind; id: string }) {
  switch (kind) {
    case "age":
      return <AgeWidget />;
    case "date":
      return <DateWidget />;
    case "yearGoals":
      return <GoalWidget scope="year" />;
    case "monthGoals":
      return <GoalWidget scope="month" />;
    case "lastYearGoals":
      return <GoalWidget scope="year" shift={-1} />;
    case "lastMonthGoals":
      return <GoalWidget scope="month" shift={-1} />;
    case "weekGoals":
      return <WeekGoalsWidget />;
    case "scratch":
      return <ScratchWidget id={id} />;
    case "weeklyGoals":
      return <WeeklyGoals />;
    case "lifeGoals":
      return <LifeGoalsWidget />;
    case "weeks":
      return <WeeksWidget />;
    case "bubbles":
      return <BubblesWidget />;
    case "lifeMap":
      return <LifeMapWidget />;
    case "recentNotes":
      return <RecentNotesWidget />;
    case "reminders":
      return <RemindersWidget />;
    case "dayGoals":
      return <DayGoalsWidget />;
    case "tracker":
      return <TrackerWidget />;
  }
}

/** Exact age, and how far through the current year of life you are. */
function AgeWidget() {
  const birthDate = usePlan((s) => s.settings.birthDate);
  const name = usePlan((s) => s.settings.name);
  const { age, week } = currentCell(birthDate);
  const through = Math.min(100, Math.round((week / WEEKS_PER_YEAR) * 100));

  return (
    <div className="flex h-full flex-col justify-center gap-4 sm:flex-row sm:items-center sm:gap-8">
      <div className="flex items-baseline gap-3">
        <span className="text-7xl leading-none font-semibold tracking-tight tabular-nums sm:text-8xl">
          {age}
        </span>
        <span className="text-base text-muted">
          years old
          {name ? <span className="block text-sm text-faint">{name}</span> : null}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between text-sm text-muted">
          <span>
            Week {week + 1} of your {ordinal(age + 1)} year
          </span>
          <span className="tabular-nums">{through}%</span>
        </div>
        <Meter value={through} />
        <p className="mt-2.5 text-sm text-faint">
          {WEEKS_PER_YEAR - week} weeks until you turn {age + 1}.
        </p>
      </div>
    </div>
  );
}

function DateWidget() {
  const birthDate = usePlan((s) => s.settings.birthDate);
  const now = new Date();
  const { week } = currentCell(birthDate);
  return (
    <div className="flex h-full flex-col justify-center">
      <p className="text-sm tracking-[0.14em] text-faint uppercase">
        {now.toLocaleDateString(undefined, { weekday: "long" })}
      </p>
      {/* A single column of four is narrow; the date reads better than it
          wraps. */}
      <p className="mt-1.5 text-3xl font-semibold tracking-tight tabular-nums">{md(now)}</p>
      <p className="text-xl text-muted tabular-nums">{now.getFullYear()}</p>
      <p className="mt-2.5 text-sm text-faint">Week {week + 1} of this year of your life</p>
    </div>
  );
}

/**
 * The same page the goal tab and the bubble open — not a copy of it. `shift`
 * looks at a neighbouring period instead of the one in focus, which is what
 * the two "last" cards are; opening one points the plan at it.
 */
function GoalWidget({ scope, shift = 0 }: { scope: Scope; shift?: number }) {
  const { period, noteKey, meta, trail, pin } = useGoalPage(scope, shift);
  const href = scope === "year" ? "/year" : "/month";
  const [eyebrow, heading] = period.title.split(" — ");
  const label = shift === -1 ? (scope === "year" ? "Last year" : "Last month") : eyebrow;

  return (
    <div className="flex h-full flex-col">
      {/* Opening a neighbouring period moves the plan onto it, so the tab it
          leads to shows that period rather than snapping back. */}
      <Link href={href} onClick={shift ? pin : undefined} className="block">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span
              className={`block text-xs font-medium tracking-[0.14em] uppercase ${
                shift ? "text-faint" : "text-accentink"
              }`}
            >
              {label}
            </span>
            <span className="block text-2xl font-semibold tracking-tight">{heading}</span>
          </span>
          <ArrowUpRight size={17} className="mt-1.5 shrink-0 text-faint" />
        </span>
        <span className="block truncate text-sm text-faint">
          {trail.join("  ›  ") || "Life Plan"}
        </span>
      </Link>
      <div className="mt-3 flex-1">
        <OutlineList
          meta={meta}
          noteKey={noteKey}
          empty="Nothing written yet — open it to start."
        />
      </div>
      {!!meta?.images && (
        <span className="mt-2.5 flex items-center gap-1.5 text-sm text-faint">
          <ImageIcon size={13} /> {meta.images} picture{meta.images === 1 ? "" : "s"}
        </span>
      )}
    </div>
  );
}

function WeeksWidget() {
  const { birthDate, lifespan } = usePlan((s) => s.settings);
  const lived = weeksLived(birthDate);
  const total = (lifespan + 1) * WEEKS_PER_YEAR;
  const pct = Math.min(100, Math.round((lived / total) * 100));
  return (
    <Link href="/weeks" className="flex h-full flex-col justify-center">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-medium">Weeks lived</h3>
        <ArrowUpRight size={17} className="shrink-0 text-faint" />
      </div>
      <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">
        {lived.toLocaleString()}
        <span className="text-xl font-normal text-faint"> / {total.toLocaleString()}</span>
      </p>
      <Meter value={pct} />
      <p className="mt-2.5 text-sm text-faint">
        {pct}% of a {lifespan}-year life
      </p>
    </Link>
  );
}

function BubblesWidget() {
  const tree = usePlan((s) => s.trees.life);
  const opened = Object.keys(tree.nodes).length - 1;
  return (
    <Link href="/life" className="flex h-full flex-col justify-center">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-medium">Life Plan</h3>
        <ArrowUpRight size={17} className="shrink-0 text-faint" />
      </div>
      <div className="mt-3 flex items-center gap-1.5">
        {[0, 1, 2, 3].map((i) => {
          const size = 46 - i * 8;
          return (
            <span
              key={i}
              className="rounded-full"
              style={{ width: size, height: size, ...planetStyle(168 + i * 24, size / 2) }}
            />
          );
        })}
      </div>
      <p className="mt-3.5 text-sm text-faint">
        {opened > 0 ? `${opened} bubbles so far` : "Decades, years and months"}
      </p>
    </Link>
  );
}

function LifeMapWidget() {
  const tree = usePlan((s) => s.trees.map);
  const areas = (tree.nodes[tree.rootId]?.childIds ?? [])
    .map((id) => tree.nodes[id])
    .filter(Boolean);
  return (
    <div className="flex h-full flex-col">
      <Link href="/map" className="flex items-baseline justify-between gap-2">
        <span className="text-base font-medium">Life Categories</span>
        <ArrowUpRight size={17} className="shrink-0 text-faint" />
      </Link>
      {/* One to a line: wrapped, they ran together and read as one block. Each
          opens its own bubble rather than the tab it sits on. */}
      <div className="mt-3 flex flex-col items-start gap-1.5">
        {areas.map((a) => (
          <Link
            key={a.id}
            href={`/map#${a.id}`}
            className="max-w-full truncate rounded-full px-3 py-1.5 text-sm leading-tight transition hover:brightness-105"
            style={{
              background: `hsl(${a.hue} var(--b-on-s) var(--b-on-l1) / 0.22)`,
              boxShadow: `inset 0 0 0 1px hsl(${a.hue} var(--b-on-s) var(--b-on-l1) / 0.35)`,
              color: "var(--fg)",
            }}
          >
            {a.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

function RecentNotesWidget() {
  const notes = usePlan((s) => s.notes);
  const recent = Object.entries(notes)
    .sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    .slice(0, 2) as [string, NoteMeta][];
  return (
    <div className="flex h-full flex-col">
      <Link href="/notes" className="flex items-baseline justify-between gap-2">
        <span className="text-base font-medium">Recent pages</span>
        <ArrowUpRight size={17} className="shrink-0 text-faint" />
      </Link>
      {recent.length === 0 ? (
        <p className="mt-3 text-base text-faint">Nothing written yet.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {recent.map(([key, meta]) => (
            <OutlineList key={key} meta={meta} noteKey={key} limit={3} size="sm" />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The week being written now — the same page the weekly tab opens, so a goal
 * ticked on either shows on both, and stepping to another week on the tab
 * brings the card with it.
 */
function WeekGoalsWidget() {
  const focused = usePlan((s) => s.focus.week);
  const monday = focused ?? mondayOf();
  const key = calendarWeekKey(monday);
  const meta = usePlan((s) => s.notes[key]);

  return (
    <div className="flex h-full flex-col">
      <Link href="/week" className="block">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block text-xs font-medium tracking-[0.14em] text-accentink uppercase">
              Weekly goals
            </span>
            <span className="block text-2xl font-semibold tracking-tight">{weekShort(monday)}</span>
          </span>
          <ArrowUpRight size={17} className="mt-1.5 shrink-0 text-faint" />
        </span>
      </Link>
      {/* The same seven dots the weekly page shows, so a goal has one state
          wherever it is looked at rather than a box here and a week there. */}
      <div className="mt-3 flex-1">
        <GoalList
          noteKey={key}
          meta={meta}
          days={weekDays(monday)}
          dense
          empty="Nothing written yet — open it to start."
        />
      </div>
      {!!meta?.images && (
        <span className="mt-2.5 flex items-center gap-1.5 text-sm text-faint">
          <ImageIcon size={13} /> {meta.images} picture{meta.images === 1 ? "" : "s"}
        </span>
      )}
    </div>
  );
}

/**
 * Somewhere to write a thing down without deciding where it belongs. Plain
 * text, kept with the card rather than as a page, so a board can carry as
 * many as it likes and each holds its own.
 */
function ScratchWidget({ id }: { id: string }) {
  const saved = usePlan((s) => s.scratch[id] ?? "");
  const setScratch = usePlan((s) => s.setScratch);
  const [text, setText] = useState(saved);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Typed into here, saved a beat later, and flushed if the card goes away
  // mid-sentence.
  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const onChange = (next: string) => {
    setText(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setScratch(id, next), 400);
  };

  return (
    <div className="flex h-full flex-col">
      <span className="text-base font-medium">Notepad</span>
      <textarea
        value={text}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setScratch(id, text)}
        placeholder="Write it down…"
        aria-label="Notepad"
        className="mt-2 min-h-[6rem] w-full flex-1 resize-none bg-transparent text-base text-muted outline-none placeholder:text-faint"
      />
    </div>
  );
}

/** The long horizon: what should be true by when, soonest first. */
function LifeGoalsWidget() {
  const goals = usePlan((s) => s.goals);
  const notes = usePlan((s) => s.notes);
  const birthDate = usePlan((s) => s.settings.birthDate);
  const updateGoal = usePlan((s) => s.updateGoal);
  const ageNow = new Date().getFullYear() - calendarYear(birthDate, 0);
  const [expanded, setExpanded] = useState(false);
  const sorted = useMemo(() => [...goals].sort(byTargetAge), [goals]);
  const shown = expanded ? sorted : sorted.slice(0, 4);

  return (
    <div className="flex h-full flex-col">
      <Link href="/goals" className="flex items-baseline justify-between gap-2">
        <span className="text-base font-medium">Life goals</span>
        <ArrowUpRight size={17} className="shrink-0 text-faint" />
      </Link>

      {shown.length === 0 ? (
        <p className="mt-3 text-base text-faint">Nothing set yet.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {shown.map((goal) => {
            const away = goal.targetAge - ageNow;
            return (
              <li key={goal.id} className="flex items-start gap-2.5">
                <button
                  onClick={() => updateGoal(goal.id, { done: !goal.done })}
                  aria-pressed={goal.done}
                  aria-label={`${goal.done ? "Untick" : "Tick"} ${goal.title || "this goal"}`}
                  className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
                    goal.done
                      ? "border-transparent bg-done text-white"
                      : "border-edge2 text-transparent hover:border-accent"
                  }`}
                >
                  <Check size={12} />
                </button>
                <Link
                  href={goal.plan === "house" ? "/house" : "/goals"}
                  className={`min-w-0 flex-1 truncate text-base ${
                    goal.done ? "text-faint line-through" : "text-muted"
                  }`}
                >
                  {goal.title || "Untitled goal"}
                  {notes[goalNoteKey(goal.id)] && <span className="text-faint"> ·</span>}
                </Link>
                <span className="shrink-0 text-sm text-faint tabular-nums">
                  {away > 0 ? `${away}y` : away === 0 ? "now" : "—"}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {sorted.length > 4 && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 self-start text-sm text-faint transition hover:text-fg"
        >
          {expanded ? "Show less" : `+${sorted.length - 4} more`}
        </button>
      )}
    </div>
  );
}

/** What is due, soonest first, with anything overdue called out. */
/** Today's page, on the board: what the day is for, and what is left of it. */
function DayGoalsWidget() {
  const hydrated = useHydrated();
  const today = hydrated ? iso(new Date()) : "";
  const key = dayNoteKey(today);
  const meta = usePlan((s) => s.notes[key]);

  return (
    <div className="flex h-full flex-col">
      <Link href="/day" className="block">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="block text-xs font-medium tracking-[0.14em] text-accentink uppercase">
              Today
            </span>
            <span className="block text-2xl font-semibold tracking-tight">
              {hydrated ? new Date().toLocaleDateString(undefined, { weekday: "long" }) : "\u00a0"}
            </span>
          </span>
          <ArrowUpRight size={17} className="mt-1.5 shrink-0 text-faint" />
        </span>
      </Link>
      <div className="mt-3 flex-1">
        {hydrated && (
          <GoalList
            noteKey={key}
            meta={meta}
            dense
            empty="Nothing down for today — open it and say what it is for."
          />
        )}
      </div>
    </div>
  );
}

/**
 * This week's tracker, as a card: today's box for anything daily, and the
 * count so far for anything weekly or monthly. Ticking here writes the same
 * tick the Tracker tab does.
 */
function TrackerWidget() {
  const habits = usePlan((s) => s.habits);
  const log = usePlan((s) => s.tracker);
  const setTick = usePlan((s) => s.setTick);
  const [expanded, setExpanded] = useState(false);

  // Only knowable in the browser: a static build would bake a stale date in.
  const hydrated = useHydrated();
  const now = hydrated ? new Date() : null;

  const live = habits.filter((h) => !h.archivedAt);
  const shown = expanded ? live : live.slice(0, 5);

  return (
    <div className="flex h-full flex-col">
      <Link href="/tracker" className="flex items-baseline justify-between gap-2">
        <span className="text-base font-medium">Tracker</span>
        <ArrowUpRight size={17} className="shrink-0 text-faint" />
      </Link>

      {!now ? (
        <p className="mt-3 text-base text-faint">Loading…</p>
      ) : live.length === 0 ? (
        <p className="mt-3 text-base text-faint">
          Nothing tracked yet — open it to add the first thing.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {shown.map((habit) => {
            const key = periodKey(habit.cadence, now);
            const count = doneIn(log, habit, key);
            const target = habit.cadence === "daily" ? 1 : Math.max(1, habit.target);
            const done = count >= target;
            const streak = streakOf(log, habit, key);
            // A weekly thing is kept by the day, so a press here is today's
            // box — the same tick the week page and the Tracker write.
            const at = habit.cadence === "weekly" ? periodKey("daily", now) : key;
            const onToday = countAt(log, habit.id, at) > 0;
            return (
              <li key={habit.id} className="flex items-center gap-2.5">
                <button
                  onClick={() =>
                    habit.cadence === "weekly"
                      ? setTick(habit.id, at, onToday ? 0 : 1)
                      : setTick(habit.id, key, done ? 0 : count + 1)
                  }
                  aria-pressed={habit.cadence === "weekly" ? onToday : done}
                  aria-label={
                    habit.cadence === "weekly"
                      ? `${onToday ? "Clear" : "Tick"} ${habit.title} for today`
                      : `${done ? "Clear" : "Tick"} ${habit.title}`
                  }
                  className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition ${
                    done
                      ? "border-transparent bg-done text-white"
                      : count > 0
                        ? // Begun but not met: the ring says so, so a part-done
                          // week does not read as an untouched one.
                          "border-done bg-donesoft text-transparent"
                        : "border-edge2 text-transparent hover:border-accent hover:text-accent/40"
                  }`}
                >
                  <Check size={12} />
                </button>
                <span
                  className={`min-w-0 flex-1 truncate text-base ${done ? "text-faint" : "text-muted"}`}
                >
                  {habit.title}
                </span>
                {target > 1 && (
                  <span className="shrink-0 text-sm text-faint tabular-nums">
                    {count}/{target}
                  </span>
                )}
                {streak > 1 && (
                  <span className="shrink-0 text-xs text-accentink tabular-nums">{streak}×</span>
                )}
              </li>
            );
          })}
          {live.length > 5 && (
            <li className="pl-[28px] text-sm">
              <button
                onClick={() => setExpanded((v) => !v)}
                className="text-faint transition hover:text-fg"
              >
                {expanded ? "Show less" : `+${live.length - 5} more`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function RemindersWidget() {
  const reminders = usePlan((s) => s.reminders);
  const updateReminder = usePlan((s) => s.updateReminder);
  const [expanded, setExpanded] = useState(false);
  const outstanding = useMemo(() => [...reminders].filter((r) => !r.done).sort(byDue), [reminders]);
  const due = expanded ? outstanding : outstanding.slice(0, 4);
  const overdue = reminders.filter((r) => !r.done && (daysUntil(r.due) ?? 1) < 0).length;

  return (
    <div className="flex h-full flex-col">
      <Link href="/reminders" className="flex items-baseline justify-between gap-2">
        <span className="text-base font-medium">Reminders</span>
        <ArrowUpRight size={17} className="shrink-0 text-faint" />
      </Link>

      {due.length === 0 ? (
        <p className="mt-3 text-base text-faint">Nothing outstanding.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {due.map((r) => {
            const label = dueLabel(r.due);
            return (
              <li key={r.id} className="flex items-start gap-2.5">
                {/* The same box the Reminders tab shows, on the same state. */}
                <button
                  onClick={() => updateReminder(r.id, { done: true })}
                  aria-label={`Mark ${reminderTitle(r.title)} done`}
                  className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border border-edge2 text-transparent transition hover:border-accent hover:text-accent/40"
                >
                  <Check size={12} />
                </button>
                <Link href="/reminders" className="min-w-0 flex-1 truncate text-base text-muted">
                  {reminderTitle(r.title)}
                  <span className={`ml-2 text-sm ${TONE[label.tone]}`}>{label.text}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {outstanding.length > 4 && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 self-start text-sm text-faint transition hover:text-fg"
        >
          {expanded ? "Show less" : `+${outstanding.length - 4} more`}
        </button>
      )}

      {overdue > 0 && <p className="mt-auto pt-3 text-sm text-dangerink">{overdue} overdue</p>}
    </div>
  );
}

const TONE: Record<DueTone, string> = {
  overdue: "text-dangerink font-medium",
  today: "text-accentink font-medium",
  soon: "text-muted",
  later: "text-faint",
  none: "text-faint",
};

function Meter({ value }: { value: number }) {
  return (
    <div
      className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface3"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${value}%` }} />
    </div>
  );
}

function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}
