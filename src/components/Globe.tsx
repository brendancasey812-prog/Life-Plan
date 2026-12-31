"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { geoContains, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { COUNTRIES, type Country } from "@/lib/world";

/** How a country is marked on the globe. */
export type Mark = "been" | "planned" | null;

/**
 * The world as a sphere you can turn with a finger. Canvas rather than a
 * thousand SVG nodes: every country is redrawn on every frame of a drag, and
 * at 110m resolution that is a few hundred thousand points a second, which
 * the DOM would not keep up with.
 */
export function Globe({
  markOf,
  selected,
  onSelect,
  spin = true,
}: {
  markOf: (id: string) => Mark;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Turns slowly on its own until it is touched. */
  spin?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState(0);
  const [hover, setHover] = useState<string | null>(null);

  // Rotation and zoom live in a ref: a drag changes them every pointer event,
  // and routing that through state would re-render the tree sixty times a
  // second to draw on a canvas that React does not own anyway.
  const view = useRef({ lambda: -20, phi: -20, zoom: 1, idle: true });
  const drag = useRef<{ x: number; y: number; lambda: number; phi: number } | null>(null);
  const frame = useRef(0);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setSize(Math.min(el.clientWidth, el.clientHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(() => {
    const el = canvas.current;
    if (!el || !size) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (el.width !== size * dpr) {
      el.width = size * dpr;
      el.height = size * dpr;
    }
    const ctx = el.getContext("2d");
    if (!ctx) return;

    const css = getComputedStyle(document.documentElement);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    const accent = v("--accent", "#5fd3bb");
    const ink = v("--fg", "#e6edf3");
    const faint = v("--faint", "#68798a");

    // The sphere leaves room for its own glow: a halo drawn wider than the
    // canvas gets cut off square, and a faint rectangle around a planet is
    // the one thing that gives away that it is a drawing.
    const edge = size / 2;
    const r = edge * 0.82 * view.current.zoom;
    const projection = geoOrthographic()
      .scale(r)
      .translate([size / 2, size / 2])
      .rotate([view.current.lambda, view.current.phi])
      .clipAngle(90);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const path = geoPath(projection, ctx);

    // The air around it, so the sphere sits in something rather than being
    // cut out of the page.
    const halo = ctx.createRadialGradient(
      size / 2,
      size / 2,
      r * 0.92,
      size / 2,
      size / 2,
      r * 1.3,
    );
    halo.addColorStop(0, withAlpha(accent, 0.22));
    halo.addColorStop(1, withAlpha(accent, 0));
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, r * 1.3, 0, Math.PI * 2);
    ctx.fill();

    // The ocean, lit from the top left so the ball reads as a ball.
    const sea = ctx.createRadialGradient(
      size / 2 - r * 0.42,
      size / 2 - r * 0.46,
      r * 0.08,
      size / 2,
      size / 2,
      r,
    );
    sea.addColorStop(0, withAlpha(accent, 0.3));
    sea.addColorStop(0.55, withAlpha(ink, 0.07));
    sea.addColorStop(1, withAlpha(ink, 0.02));
    ctx.beginPath();
    path({ type: "Sphere" });
    ctx.fillStyle = sea;
    ctx.fill();

    // Latitude and longitude, faint enough to read as texture.
    ctx.beginPath();
    path(geoGraticule10());
    ctx.strokeStyle = withAlpha(faint, 0.18);
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Every country, then the marked ones over the top so a border never
    // cuts across a fill.
    for (const country of COUNTRIES) {
      const mark = markOf(country.id);
      if (mark) continue;
      ctx.beginPath();
      path(country.feature);
      ctx.fillStyle = withAlpha(ink, country.id === hover ? 0.3 : 0.16);
      ctx.fill();
      ctx.strokeStyle = withAlpha(ink, 0.22);
      ctx.lineWidth = 0.4;
      ctx.stroke();
    }

    for (const country of COUNTRIES) {
      const mark = markOf(country.id);
      if (!mark) continue;
      ctx.beginPath();
      path(country.feature);
      if (mark === "been") {
        ctx.fillStyle = withAlpha(accent, country.id === hover ? 0.95 : 0.8);
        ctx.fill();
        ctx.strokeStyle = withAlpha(accent, 1);
        ctx.lineWidth = 0.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = withAlpha(accent, country.id === hover ? 0.28 : 0.16);
        ctx.fill();
        ctx.setLineDash([3, 2.5]);
        ctx.strokeStyle = withAlpha(accent, 0.85);
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Whatever is being looked at, drawn last and brightest.
    const chosen = COUNTRIES.find((c) => c.id === selected);
    if (chosen) {
      ctx.beginPath();
      path(chosen.feature);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // The edge of the world.
    ctx.beginPath();
    path({ type: "Sphere" });
    ctx.strokeStyle = withAlpha(accent, 0.45);
    ctx.lineWidth = 1;
    ctx.stroke();
  }, [size, hover, selected, markOf]);

  // One loop: it turns itself until it is touched, and after that only
  // redraws when something has changed.
  useEffect(() => {
    if (!size) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (spin && view.current.idle && !reduced && !drag.current) {
        view.current.lambda = (view.current.lambda + dt * 0.004) % 360;
      }
      draw();
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [draw, size, spin]);

  /** Where on the globe a pointer is, or null for empty space. */
  const at = (e: React.PointerEvent | React.MouseEvent): Country | undefined => {
    const el = canvas.current;
    if (!el || !size) return undefined;
    const box = el.getBoundingClientRect();
    // The sphere leaves room for its own glow: a halo drawn wider than the
    // canvas gets cut off square, and a faint rectangle around a planet is
    // the one thing that gives away that it is a drawing.
    const edge = size / 2;
    const r = edge * 0.82 * view.current.zoom;
    const projection = geoOrthographic()
      .scale(r)
      .translate([size / 2, size / 2])
      .rotate([view.current.lambda, view.current.phi])
      .clipAngle(90);
    const point = projection.invert?.([
      ((e.clientX - box.left) / box.width) * size,
      ((e.clientY - box.top) / box.height) * size,
    ]);
    if (!point) return undefined;
    return COUNTRIES.find((c) => geoContains(c.feature, point));
  };

  return (
    <div ref={wrap} className="relative flex h-full w-full items-center justify-center">
      <canvas
        ref={canvas}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="touch-none select-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          view.current.idle = false;
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            lambda: view.current.lambda,
            phi: view.current.phi,
          };
        }}
        onPointerMove={(e) => {
          if (!drag.current) {
            const here = at(e);
            setHover(here?.id ?? null);
            return;
          }
          // A drag of the globe's width turns it half way round, whichever
          // way the finger goes — it is a ball, not a carousel.
          const k = 180 / (size * view.current.zoom);
          view.current.lambda = drag.current.lambda + (e.clientX - drag.current.x) * k;
          view.current.phi = Math.max(
            -90,
            Math.min(90, drag.current.phi - (e.clientY - drag.current.y) * k),
          );
        }}
        onPointerUp={(e) => {
          const moved =
            drag.current && Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) > 4;
          drag.current = null;
          // A turn is not a tap: only a pointer that stayed put picks a place.
          if (!moved) onSelect(at(e)?.id ?? null);
        }}
        onPointerLeave={() => {
          drag.current = null;
          setHover(null);
        }}
        onWheel={(e) => {
          view.current.idle = false;
          view.current.zoom = Math.max(
            0.85,
            Math.min(4, view.current.zoom * (e.deltaY < 0 ? 1.08 : 0.93)),
          );
        }}
        aria-label="A globe. Drag to turn it, scroll to zoom, tap a country to choose it."
        role="img"
      />

      {hover && (
        <span className="pointer-events-none absolute bottom-2 rounded-full bg-sheetsolid/90 px-3 py-1 text-xs text-muted">
          {COUNTRIES.find((c) => c.id === hover)?.name}
        </span>
      )}
    </div>
  );
}

/**
 * A CSS colour with an alpha put on it. The palette is written with
 * `light-dark()`, so what comes back from the computed style is already
 * resolved to one of `rgb(…)`, `#rrggbb` or `oklch(…)`; canvas takes any of
 * them, but none of them take an alpha, so it goes on here.
 */
function withAlpha(colour: string, alpha: number): string {
  if (colour.startsWith("#")) {
    const hex = colour.slice(1);
    const full =
      hex.length === 3
        ? hex
            .split("")
            .map((c) => c + c)
            .join("")
        : hex;
    const n = parseInt(full.slice(0, 6), 16);
    return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alpha})`;
  }
  const nums = colour.match(/-?[\d.]+%?/g);
  if (colour.startsWith("oklch") && nums?.length) {
    return `oklch(${nums.slice(0, 3).join(" ")} / ${alpha})`;
  }
  if (nums && nums.length >= 3) {
    return `rgb(${nums[0]} ${nums[1]} ${nums[2]} / ${alpha})`;
  }
  return colour;
}
