"use client";

import { useId, useState, type ReactNode } from "react";
import { Table2 } from "lucide-react";

/**
 * The pieces every chart on the report is built from.
 *
 * Three rules run through all of them, and they are the reason the charts
 * are hand-drawn rather than taken off a library:
 *
 *  · A colour says which area something belongs to, never how big it is or
 *    where it sits in a sorted list. Marks carry colour; text never does.
 *  · Nothing is reachable by hover alone. Every figure also appears in a
 *    table behind the Table button, which is the same numbers, in order.
 *  · Marks are thin, gridlines are hairlines, and the white between marks
 *    does the separating — no borders drawn round a bar to fence it off.
 */

/* ── The card a chart sits in ──────────────────────────────────────────── */

export function Figure({
  title,
  caption,
  legend,
  table,
  children,
}: {
  title: string;
  caption?: string;
  legend?: ReactNode;
  /** The same numbers as a table — never the only copy of anything. */
  table?: ReactNode;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="rounded-2xl bg-surface p-5 raise sm:p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="display text-[1.2rem]">{title}</h2>
        {table && (
          <button
            onClick={() => setAsTable((v) => !v)}
            aria-pressed={asTable}
            className={`ml-auto flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition ${
              asTable
                ? "border-transparent bg-accent text-white"
                : "border-edge text-muted hover:bg-surface2 hover:text-fg"
            }`}
          >
            <Table2 size={13} /> Table
          </button>
        )}
      </div>
      {caption && <p className="mt-1 text-sm text-faint">{caption}</p>}
      {legend && !asTable && <div className="mt-4">{legend}</div>}
      <div className="mt-4">{asTable ? table : children}</div>
    </section>
  );
}

/** Names and swatches, so identity is never carried by colour alone. */
export function Legend({ items }: { items: { label: string; colour: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-sm text-muted">
          <span
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
            style={{ background: item.colour }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/* ── Hover ─────────────────────────────────────────────────────────────── */

/** One tooltip per chart, moved about rather than one per mark. */
export function useTip() {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const show = (e: { currentTarget: Element; clientX: number; clientY: number }, text: string) => {
    const box = e.currentTarget.closest("[data-plot]")?.getBoundingClientRect();
    if (!box) return;
    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, text });
  };
  const hide = () => setTip(null);
  const node = tip ? (
    <span
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-lg bg-sheetsolid px-2.5 py-1.5 text-xs whitespace-nowrap text-fg raise-2"
      style={{ left: tip.x, top: tip.y }}
    >
      {tip.text}
    </span>
  ) : null;
  return { show, hide, node };
}

/* ── Figures that are numbers, not charts ──────────────────────────────── */

/** The one number the page leads with. Proportional figures: 121 at 52px
 *  should not be set on the width of three zeroes. */
export function Hero({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="display text-[3.1rem] leading-[1.05] sm:text-[3.6rem]">{value}</p>
      <p className="mt-1 text-base text-muted">{label}</p>
    </div>
  );
}

export function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl bg-surface2 px-4 py-3.5">
      <p className="text-sm text-faint">{label}</p>
      <p className="display mt-0.5 text-[1.7rem] leading-none">{value}</p>
      {note && <p className="mt-1.5 text-xs text-faint">{note}</p>}
    </div>
  );
}

/* ── Geometry shared by the bar charts ─────────────────────────────────── */

/** A bar with its data-end rounded and its baseline square. */
function barPath(x: number, y: number, w: number, h: number, round: boolean): string {
  const r = round ? Math.min(4, w / 2, h) : 0;
  if (h <= 0) return "";
  return [
    `M${x} ${y + h}`,
    `V${y + r}`,
    r ? `A${r} ${r} 0 0 1 ${x + r} ${y}` : "",
    `H${x + w - r}`,
    r ? `A${r} ${r} 0 0 1 ${x + w} ${y + r}` : "",
    `V${y + h}`,
    "Z",
  ].join(" ");
}

/** Axis ticks at clean numbers, and the top of the scale they imply. */
function scaleOf(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 4, ticks: [0, 2, 4] };
  const rough = max / 2;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= rough) ?? mag * 10;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = 0; t <= top + 1e-9; t += step) ticks.push(+t.toFixed(4));
  return { top, ticks };
}

/* ── A year, day by day ────────────────────────────────────────────────── */

const HEAT = ["var(--heat-1)", "var(--heat-2)", "var(--heat-3)", "var(--heat-4)", "var(--heat-5)"];

/**
 * Which step a day takes, measured against the best day of the year rather
 * than against a fixed 1–4. Most days of a kept year hold one or two things,
 * and on a fixed scale a whole year of them lands on the same near-empty
 * step: the grid goes flat exactly when it is working. Anything above zero
 * clears the first step, so a day that happened never reads as a day that
 * did not.
 */
const heatStep = (n: number, most: number) =>
  HEAT[n <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((n / Math.max(1, most)) * 4)))];

/**
 * Every day of the year, a column a week, Sunday at the top. Magnitude, so
 * one hue light to dark rather than five colours: the question a reader asks
 * of this grid is "how much", never "which".
 */
export function HeatYear({
  year,
  counts,
  today,
}: {
  year: number;
  counts: Record<string, number>;
  today: string;
}) {
  const tip = useTip();
  const id = useId();
  const cell = 15;
  const gap = 3;
  const pitch = cell + gap;
  const padTop = 18;

  const jan = new Date(year, 0, 1);
  const days: { date: string; col: number; row: number; month: number; day: number }[] = [];
  const firstCol = jan.getDay();
  for (let at = new Date(year, 0, 1); at.getFullYear() === year; at.setDate(at.getDate() + 1)) {
    const since = Math.round((at.getTime() - jan.getTime()) / 86400000);
    days.push({
      date: `${year}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`,
      col: Math.floor((since + firstCol) / 7),
      row: at.getDay(),
      month: at.getMonth(),
      day: at.getDate(),
    });
  }
  const cols = Math.max(...days.map((d) => d.col)) + 1;
  const w = cols * pitch - gap;
  const h = padTop + 7 * pitch - gap;

  const most = Math.max(0, ...Object.values(counts));
  const months = days.filter((d) => d.day === 1);
  const names = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  return (
    <div data-plot className="relative">
      {/* Fifty-three columns cannot be squeezed into a phone and stay
          readable, so below about 740px the year scrolls sideways at a size
          a thumb can hit rather than shrinking into a smear. */}
      <div className="-mx-1 overflow-x-auto px-1">
        <svg
          viewBox={`0 0 ${w} ${h}`}
          width="100%"
          role="img"
          aria-label={`Every day of ${year}, shaded by how much was ticked on it`}
          style={{ minWidth: 700, maxHeight: h * 1.5 }}
        >
          {months.map((m) => (
            <text
              key={m.month}
              x={m.col * pitch}
              y={11}
              className="fill-[var(--faint)] text-[11px]"
              style={{ fontSize: 11 }}
            >
              {names[m.month].slice(0, 3)}
            </text>
          ))}
          {days.map((d) => {
            const n = counts[d.date] ?? 0;
            const ahead = d.date > today;
            return (
              <rect
                key={d.date}
                x={d.col * pitch}
                y={padTop + d.row * pitch}
                width={cell}
                height={cell}
                rx={3.5}
                fill={heatStep(n, most)}
                opacity={ahead ? 0.4 : 1}
                onMouseMove={(e) =>
                  tip.show(
                    e,
                    ahead
                      ? `${names[d.month]} ${d.day} — still to come`
                      : `${names[d.month]} ${d.day} — ${n === 0 ? "nothing ticked" : `${n} ticked`}`,
                  )
                }
                onMouseLeave={tip.hide}
              >
                <title>{`${names[d.month]} ${d.day}: ${n}`}</title>
              </rect>
            );
          })}
          <desc id={id}>A cell per day, darker where more was ticked.</desc>
        </svg>
      </div>
      {tip.node}
      <div className="mt-3 flex items-center gap-2 text-xs text-faint">
        Nothing
        {HEAT.map((step, i) => (
          <span
            key={i}
            aria-hidden
            className="h-3 w-3 rounded-[3px]"
            style={{ background: step }}
          />
        ))}
        More · days still to come are dimmed
      </div>
    </div>
  );
}

/* ── A stack a month ───────────────────────────────────────────────────── */

export function StackedColumns({
  labels,
  series,
  rows,
  unit,
}: {
  /** One per column, along the bottom. */
  labels: string[];
  /** One per band of a column, in a fixed order with fixed colours. */
  series: { label: string; colour: string }[];
  /** `rows[column][band]` — how much of that band in that column. */
  rows: number[][];
  unit: string;
}) {
  const tip = useTip();
  const w = 760;
  const h = 276;
  const padL = 34;
  const padB = 26;
  // Room above the plot for the topmost tick and for the one bar that says
  // its number: a label clipped by its own container is not a label.
  const padT = 18;
  const plotW = w - padL;
  const plotH = h - padB;

  const totals = rows.map((r) => r.reduce((a, b) => a + b, 0));
  const { top, ticks } = scaleOf(Math.max(...totals, 0));
  const band = plotW / rows.length;
  const barW = Math.min(24, band * 0.56);
  const y = (v: number) => plotH - (v / top) * (plotH - padT);
  const peak = totals.indexOf(Math.max(...totals));

  return (
    <div data-plot className="relative">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width="100%"
        role="img"
        aria-label="Sessions each month, split by area"
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text
              x={padL - 8}
              y={y(t) + 4}
              textAnchor="end"
              style={{ fontSize: 11 }}
              className="fill-[var(--faint)] tabular-nums"
            >
              {t}
            </text>
          </g>
        ))}

        {rows.map((column, c) => {
          const x = padL + c * band + (band - barW) / 2;
          let cursor = plotH;
          return (
            <g key={c}>
              {column.map((value, s) => {
                if (value <= 0) return null;
                const full = (value / top) * (plotH - padT);
                // Two pixels of the surface separate one band from the next,
                // so neighbouring colours never touch and nothing needs a
                // line drawn round it.
                const drawn = Math.max(1, full - 2);
                const yTop = cursor - full;
                cursor -= full;
                const isTop = column.slice(s + 1).every((v) => v <= 0);
                return (
                  <path
                    key={s}
                    d={barPath(x, yTop + (full - drawn), barW, drawn, isTop)}
                    fill={series[s].colour}
                    onMouseMove={(e) =>
                      tip.show(e, `${labels[c]} · ${series[s].label} — ${value} ${unit}`)
                    }
                    onMouseLeave={tip.hide}
                  >
                    <title>{`${labels[c]} ${series[s].label}: ${value}`}</title>
                  </path>
                );
              })}
              {/* The biggest month says its number; the rest are read off
                  the axis, the tooltip or the table. */}
              {c === peak && totals[c] > 0 && (
                <text
                  x={x + barW / 2}
                  y={y(totals[c]) - 7}
                  textAnchor="middle"
                  style={{ fontSize: 12, fontWeight: 600 }}
                  className="fill-[var(--fg)] tabular-nums"
                >
                  {totals[c]}
                </text>
              )}
              <text
                x={padL + c * band + band / 2}
                y={h - 8}
                textAnchor="middle"
                style={{ fontSize: 11 }}
                className="fill-[var(--faint)]"
              >
                {labels[c]}
              </text>
            </g>
          );
        })}
      </svg>
      {tip.node}
    </div>
  );
}

/* ── One bar per year ──────────────────────────────────────────────────── */

export function Columns({
  rows,
  unit,
}: {
  rows: { label: string; value: number }[];
  unit: string;
}) {
  const tip = useTip();
  const w = 760;
  const h = 246;
  const padL = 34;
  const padB = 26;
  const padT = 18;
  const plotH = h - padB;
  const plotW = w - padL;
  const { top, ticks } = scaleOf(Math.max(...rows.map((r) => r.value), 0));
  const band = plotW / rows.length;
  const barW = Math.min(24, band * 0.42);
  const y = (v: number) => plotH - (v / top) * (plotH - padT);

  return (
    <div data-plot className="relative">
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label="Total each year">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={w} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
            <text
              x={padL - 8}
              y={y(t) + 4}
              textAnchor="end"
              style={{ fontSize: 11 }}
              className="fill-[var(--faint)] tabular-nums"
            >
              {t}
            </text>
          </g>
        ))}
        {rows.map((row, i) => {
          const x = padL + i * band + (band - barW) / 2;
          return (
            <g key={row.label}>
              <path
                d={barPath(x, y(row.value), barW, plotH - y(row.value), true)}
                fill="var(--accent)"
                onMouseMove={(e) => tip.show(e, `${row.label} — ${row.value} ${unit}`)}
                onMouseLeave={tip.hide}
              >
                <title>{`${row.label}: ${row.value}`}</title>
              </path>
              <text
                x={x + barW / 2}
                y={y(row.value) - 7}
                textAnchor="middle"
                style={{ fontSize: 12, fontWeight: 600 }}
                className="fill-[var(--fg)] tabular-nums"
              >
                {row.value}
              </text>
              <text
                x={padL + i * band + band / 2}
                y={h - 8}
                textAnchor="middle"
                style={{ fontSize: 11 }}
                className="fill-[var(--faint)]"
              >
                {row.label}
              </text>
            </g>
          );
        })}
      </svg>
      {tip.node}
    </div>
  );
}

/* ── A ratio a row ─────────────────────────────────────────────────────── */

/**
 * A name, a bar and a figure per row, every bar on the same baseline. Each
 * row is measured against its own target, so the bars compare how well each
 * thing is being kept up — not how much of it there is.
 */
export function MeterList({
  rows,
}: {
  rows: { label: string; note: string; figure: string; of: number; colour: string }[];
}) {
  if (!rows.length) return null;
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((row) => (
        <li
          key={row.label}
          className="grid grid-cols-[minmax(7rem,1.1fr)_minmax(0,2fr)_auto] items-center gap-x-4 gap-y-1 max-sm:grid-cols-[1fr_auto]"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: row.colour }}
            />
            <span className="truncate text-[1.02rem]">{row.label}</span>
          </span>
          <span
            className="h-2.5 overflow-hidden rounded-full max-sm:order-3 max-sm:col-span-2"
            style={{ background: `color-mix(in oklab, ${row.colour} 16%, transparent)` }}
          >
            <span
              className="block h-full rounded-full"
              style={{ width: `${Math.round(row.of * 100)}%`, background: row.colour }}
            />
          </span>
          <span className="text-right text-sm text-muted tabular-nums">{row.figure}</span>
          <span className="text-xs text-faint max-sm:hidden" style={{ gridColumn: "1" }}>
            {row.note}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── The table behind every chart ──────────────────────────────────────── */

export function DataTable({ head, body }: { head: string[]; body: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-edge text-left">
            {head.map((cell, i) => (
              <th
                key={cell}
                className={`py-2 pr-3 font-medium text-faint ${i ? "text-right" : ""}`}
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, r) => (
            <tr key={r} className="border-b border-edge last:border-b-0">
              {row.map((cell, i) => (
                <td
                  key={i}
                  className={`py-2 pr-3 ${i ? "text-right tabular-nums text-muted" : "text-fg"}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
