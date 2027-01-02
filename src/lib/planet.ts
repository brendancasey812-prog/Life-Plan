import type { CSSProperties } from "react";

/**
 * The same lightness reads very differently by hue — a yellow at 56% is far
 * brighter than a blue at 56%, and the labels are white. This pulls the warm
 * half of the wheel down so every planet carries its text, and leaves the
 * cool half alone.
 */
export function hueDrop(hue: number): number {
  const warm = Math.max(0, Math.cos(((hue - 70) * Math.PI) / 180));
  return +(warm * 16).toFixed(1);
}

/**
 * A flat, clearly outlined disc rather than a modelled sphere. The heavy
 * version — strong terminator, dark limb, inset shading either side, a big
 * cast shadow — made a ring of a dozen of them tiring to look at, so this
 * keeps only a soft sheen for a little life and spends the contrast on the
 * edge instead.
 *
 * Hue, saturation and lightness all come from the palette variables, so the
 * colour scheme is untouched and both themes are handled where they always
 * were. `radius` is needed because the border and the lift are drawn in
 * pixels and so have to scale with the bubble.
 */
export function planetStyle(hue: number, radius: number, dim = false): CSSProperties {
  const v = dim ? "dim" : "on";
  const d = hueDrop(hue);
  /** Lightness from the palette, pulled down for warm hues and by `extra`. */
  const l = (n: 1 | 2, extra = 0) => `calc(var(--b-${v}-l${n}) - ${(d + extra).toFixed(1)}%)`;
  const a = `var(--b-${v}-a)`;
  const r = Math.max(12, radius);
  // Inset, so the border never widens the bubble's footprint and the layout
  // solver's spacing still holds.
  const border = Math.max(1.5, r * 0.04).toFixed(1);
  // Measured against this bubble's own fill rather than a fixed lightness, so
  // a dark bubble gets as much edge as a pale one: darker in light, lighter in
  // dark, by the same amount either way.
  const edge = `calc(${l(2)} - 17% + var(--dk) * 40%)`;

  return {
    background: [
      `radial-gradient(circle at 34% 26%, rgb(255 255 255 / 0.13), rgb(255 255 255 / 0) 60%)`,
      `linear-gradient(155deg, hsl(${hue} var(--b-${v}-s) ${l(1)} / ${a}), hsl(${hue} var(--b-${v}-s2) ${l(2)} / ${a}))`,
    ].join(", "),
    boxShadow: [
      `inset 0 0 0 ${border}px hsl(${hue} 42% ${edge} / var(--b-ring-a))`,
      `0 ${(r * 0.05).toFixed(1)}px ${(r * 0.13).toFixed(1)}px ${(-r * 0.09).toFixed(1)}px rgb(0 0 0 / var(--b-shadow-a))`,
    ].join(", "),
  };
}

/**
 * The same colour as a planet, laid into a card. No coloured border: the whole
 * tile carries the hue, with a sheen off the top-left corner for a little
 * depth and a soft lift so it sits above the board rather than in it. The
 * labels on top are white, which is what `hueDrop` is protecting.
 */
export function tileStyle(hue: number): CSSProperties {
  const d = hueDrop(hue);
  const l = (n: 1 | 2) => `calc(var(--b-on-l${n}) - ${d.toFixed(1)}%)`;
  const a = `var(--b-on-a)`;
  return {
    background: [
      // A light that falls from the top edge rather than a corner sheen, so a
      // board of tiles reads as one surface lit once, not a dozen glass beads.
      `linear-gradient(to bottom, rgb(255 255 255 / 0.1), rgb(255 255 255 / 0) 42%)`,
      `linear-gradient(168deg, hsl(${hue} var(--b-on-s) ${l(1)} / ${a}), hsl(${hue} var(--b-on-s2) ${l(2)} / ${a}))`,
    ].join(", "),
    boxShadow: [
      // A hairline of the tile's own colour, lighter than the fill: it draws
      // the edge without the white outline that made every tile look stickered
      // onto the page.
      `inset 0 0 0 1px hsl(${hue} 30% calc(${l(1)} + 14%) / 0.55)`,
      `inset 0 1px 0 0 rgb(255 255 255 / 0.14)`,
      `0 1px 2px rgb(0 0 0 / 0.07)`,
      `0 18px 30px -24px hsl(${hue} 40% 14% / calc(0.6 + var(--dk) * 0.25))`,
    ].join(", "),
  };
}

/**
 * Mixes two colours, `t` of the way from the first to the second, in the
 * browser rather than here. The areas' colours are CSS variables now — one
 * step per theme — so there is no hex to read at this point; `color-mix`
 * resolves them where they are used, and mixes in a perceptual space, which
 * hand-rolled channel averaging did not.
 */
function mix(a: string, b: string, t: number): string {
  const at = Math.round(Math.min(1, Math.max(0, t)) * 100);
  return `color-mix(in oklab, ${b} ${at}%, ${a})`;
}

/**
 * A tile filled with a colour given to it rather than with a hue off a wheel.
 * The five areas of the plan have five plainly different colours, and a
 * timeline walks between them, so a board reads as a set rather than as one
 * green-to-blue smear.
 */
export function tileFill(colour: string): CSSProperties {
  return {
    background: [
      `linear-gradient(to bottom, rgb(255 255 255 / 0.14), rgb(255 255 255 / 0) 46%)`,
      `linear-gradient(165deg, ${mix(colour, "#ffffff", 0.06)}, ${mix(colour, "#0a0c0f", 0.34)})`,
    ].join(", "),
    boxShadow: [
      `inset 0 0 0 1px rgb(255 255 255 / 0.14)`,
      `inset 0 1px 0 0 rgb(255 255 255 / 0.18)`,
      `0 1px 2px rgb(0 0 0 / 0.1)`,
      `0 20px 32px -26px rgb(0 0 0 / calc(0.55 + var(--dk) * 0.3))`,
    ].join(", "),
  };
}

/** Where a tile sits in a run of them, as a colour from the set. */
export function rampColour(colours: string[], index: number, count: number): string {
  if (count <= 1) return colours[0];
  const at = (index / (count - 1)) * (colours.length - 1);
  const i = Math.min(colours.length - 2, Math.floor(at));
  return mix(colours[i], colours[i + 1], at - i);
}
