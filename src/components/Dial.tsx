"use client";

/**
 * The five areas of the plan, as the variables that hold their colours —
 * `globals.css` says which hex each takes in each mode, and why these five.
 *
 * Variables rather than hex so a chart, a tile and a ring all ask for the
 * same thing and all follow the theme without a line of JavaScript. Colour
 * follows the area, never a bar's position in a chart: filter a chart and
 * what is left keeps the colour it had.
 */
export const AREA_COLOURS = [
  "var(--area-1)",
  "var(--area-2)",
  "var(--area-3)",
  "var(--area-4)",
  "var(--area-5)",
];

/** One hue, light to dark: how much of something, not which something. */
export const HEAT = [
  "var(--heat-1)",
  "var(--heat-2)",
  "var(--heat-3)",
  "var(--heat-4)",
  "var(--heat-5)",
];

export const areaColour = (i: number) => AREA_COLOURS[i % AREA_COLOURS.length];

/**
 * A ring that fills as something is done. Drawn with a stroked arc rather
 * than a bar because a ring reads as one thing at a glance — how full it is —
 * where a row of bars has to be read left to right and counted.
 */
export function Ring({
  value,
  of,
  size = 56,
  colour: tint,
  label,
  centre,
}: {
  value: number;
  of: number;
  size?: number;
  /** The category's colour, so a ring is the colour of the thing it is for. */
  colour?: string;
  label?: string;
  /** What is written in the middle. Defaults to the count. */
  centre?: string;
}) {
  const done = of > 0 ? Math.min(1, value / of) : 0;
  const stroke = Math.max(3, size * 0.1);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const colour = tint ?? "var(--accent)";

  return (
    <span className="inline-flex flex-col items-center gap-1.5">
      <span
        className="relative inline-grid place-items-center"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--surface-3)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={colour}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - done)}
            className="[transition:stroke-dashoffset_420ms_cubic-bezier(0.22,1,0.36,1)]"
          />
        </svg>
        <span
          className="absolute text-[0.72rem] font-semibold tabular-nums"
          style={{ color: done >= 1 ? colour : "var(--muted)" }}
        >
          {centre ?? `${value}`}
        </span>
      </span>
      {label && <span className="max-w-[5.5rem] truncate text-[11px] text-faint">{label}</span>}
    </span>
  );
}

/**
 * The run behind a habit, one mark per period, oldest on the left. It is the
 * shape of the last few weeks rather than a number about them: a gap in the
 * line is visible in a way that "62% kept" is not.
 */
export function Run({ marks, colour: tint }: { marks: boolean[]; colour?: string }) {
  const colour = tint ?? "var(--accent)";
  return (
    <span className="flex items-end gap-[3px]" aria-hidden>
      {marks.map((on, i) => (
        <span
          key={i}
          className="w-[5px] rounded-full transition-all"
          style={{
            height: on ? 16 : 6,
            background: on ? colour : "var(--surface-3)",
          }}
        />
      ))}
    </span>
  );
}

/** Which stretch a reading covers: this week, this month, this year. */
export function RangeTabs({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (id: string) => void;
  options: { id: string; label: string }[];
}) {
  return (
    <span className="flex shrink-0 items-center rounded-full border border-edge p-0.5">
      {options.map((option) => (
        <button
          key={option.id}
          onClick={() => onChange(option.id)}
          aria-pressed={value === option.id}
          className={`rounded-full px-2.5 py-1 text-xs whitespace-nowrap transition ${
            value === option.id
              ? "bg-accentsoft font-medium text-accentink"
              : "text-faint hover:text-fg"
          }`}
        >
          {option.label}
        </button>
      ))}
    </span>
  );
}
