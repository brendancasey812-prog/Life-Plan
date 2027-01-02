"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  X,
} from "lucide-react";
import { MONTHS } from "@/lib/seed";
import { mondayOf, weekShort } from "@/lib/calendarWeek";
import { md } from "@/lib/dates";
import { todayKey } from "@/lib/goals";
import { goHome } from "@/lib/goHome";
import { useHydrated } from "@/lib/hydrated";
import { usePlan } from "@/lib/store";
import { useAutoSync } from "@/lib/useAutoSync";
import { SettingsPanel } from "./SettingsPanel";

/**
 * The whole app, laid out as a standing list rather than four menus that have
 * to be opened to find out what is behind them. Fourteen routes is too many to
 * hide: on a wide screen they all sit in the rail at once, grouped, with the
 * one you are on marked.
 */
const MENUS = [
  {
    label: "The plan",
    items: [
      { href: "/", label: "Overview" },
      { href: "/life", label: "Life Plan" },
      { href: "/map", label: "Life Categories" },
      { href: "/trips", label: "Trips" },
      { href: "/weeks", label: "Weeks" },
    ],
  },
  {
    label: "Goals",
    items: [
      { href: "/tracker", label: "Tracker" },
      { href: "/report", label: "Report" },
      { href: "/day", label: "Daily" },
      { href: "/week", label: "Weekly" },
      { href: "/month", label: "Monthly" },
      { href: "/year", label: "Yearly" },
      { href: "/goals", label: "Life Goals" },
    ],
  },
  {
    label: "Projects",
    items: [
      { href: "/house", label: "House Plan" },
      { href: "/rooms", label: "Marin Room" },
    ],
  },
  {
    label: "Written down",
    items: [
      { href: "/notes", label: "Notes" },
      { href: "/reminders", label: "Reminders" },
      { href: "/weekly", label: "Every Week" },
    ],
  },
];

const nav = MENUS.flatMap((menu) => menu.items);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [showSettings, setShowSettings] = useState(false);
  const [editingTabs, setEditingTabs] = useState(false);
  const [railOpen, setRailOpen] = useState(false);
  // The plan follows the person between their devices on its own; this is
  // only the line that says where it stands.
  const sync = useAutoSync();

  // trailingSlash: true means routes arrive as "/weeks/".
  const current = pathname.replace(/\/+$/, "") || "/";

  useEffect(() => {
    if (!railOpen) return;
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setRailOpen(false);
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [railOpen]);

  // The goal links carry the period they are pointed at, which is only knowable
  // in the browser — this is a static site, so a build-time date would go
  // stale on the shelf, and the focus itself is saved with the plan.
  const hydrated = useHydrated();
  const focus = usePlan((s) => s.focus);
  const hiddenTabs = usePlan((s) => s.settings.hiddenTabs);
  const tabOrder = usePlan((s) => s.settings.tabOrder);
  const updateSettings = usePlan((s) => s.updateSettings);

  // The rail is the user's: anything they do not use comes off it, and comes
  // back from the same place. Nothing is deleted — a hidden tab still works if
  // something links to it.
  const hidden = hiddenTabs ?? [];
  const saved = (tabOrder ?? []).map((href) => nav.find((t) => t.href === href)).filter(Boolean);
  const ordered = [
    ...(saved as typeof nav),
    ...nav.filter((tab) => !(tabOrder ?? []).includes(tab.href)),
  ];
  const shown = ordered.filter((tab) => !hidden.includes(tab.href));
  const off = ordered.filter((tab) => hidden.includes(tab.href));
  const hide = (href: string) => updateSettings({ hiddenTabs: [...hidden, href] });
  const show = (href: string) => updateSettings({ hiddenTabs: hidden.filter((h) => h !== href) });

  const nudge = (href: string, delta: -1 | 1) => {
    const order = ordered.map((t) => t.href);
    const at = order.indexOf(href);
    const onto = at + delta;
    if (at < 0 || onto < 0 || onto >= order.length) return;
    order.splice(onto, 0, ...order.splice(at, 1));
    updateSettings({ tabOrder: order });
  };

  const dated = useMemo(() => {
    if (!hydrated) return {} as Record<string, string>;
    const year = focus.year ?? todayKey("year");
    const month = focus.month ?? todayKey("month");
    return {
      "/year": `${year.year}`,
      "/month": `${MONTHS[month.month ?? 0]?.slice(0, 3)}`,
      "/week": weekShort(focus.week ?? mondayOf()),
      "/day": md(new Date()),
    };
  }, [hydrated, focus]);

  const here = nav.find((t) => t.href === current);

  const rail = (
    <div className="flex h-full flex-col gap-1 overflow-y-auto px-3 py-4">
      <Link
        href="/"
        className="display mb-3 px-2 text-[1.35rem] leading-none text-fg transition hover:text-accentink"
      >
        Life Plan
      </Link>

      {MENUS.map((menu) => {
        // A group shows what is left of it: a page taken off the rail is gone
        // from here too, and a group with nothing left goes with it.
        const items = shown.filter((tab) => menu.items.some((item) => item.href === tab.href));
        if (!items.length) return null;
        return (
          <div key={menu.label} className="mb-1">
            <p className="eyebrow px-2 pt-3 pb-1.5">{menu.label}</p>
            <ul>
              {items.map(({ href, label }) => {
                const active = current === href;
                return (
                  <li key={href} className="flex items-center gap-1">
                    <Link
                      href={href}
                      onClick={() => {
                        // Already here: send the screen home instead.
                        if (active) goHome(href);
                        // The rail is a sheet on a phone; going somewhere
                        // closes it.
                        setRailOpen(false);
                      }}
                      className={`flex min-w-0 flex-1 items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-sm transition ${
                        active
                          ? "bg-accentsoft font-medium text-accentink"
                          : "text-muted hover:bg-surface2 hover:text-fg"
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      {dated[href] && (
                        <span className="shrink-0 text-xs text-faint tabular-nums">
                          {dated[href]}
                        </span>
                      )}
                    </Link>
                    {editingTabs && (
                      <span className="flex shrink-0 items-center">
                        {/* Dragging is a mouse gesture; these move a page on
                            a phone. */}
                        <button
                          onClick={() => nudge(href, -1)}
                          aria-label={`Move ${label} up`}
                          className="rounded p-0.5 text-faint transition hover:text-fg"
                        >
                          <ChevronLeft size={13} />
                        </button>
                        <button
                          onClick={() => nudge(href, 1)}
                          aria-label={`Move ${label} down`}
                          className="rounded p-0.5 text-faint transition hover:text-fg"
                        >
                          <ChevronRight size={13} />
                        </button>
                        <button
                          onClick={() => hide(href)}
                          aria-label={`Take ${label} off the rail`}
                          className="rounded p-0.5 text-faint transition hover:text-dangerink"
                        >
                          <X size={13} />
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      {editingTabs && off.length > 0 && (
        <div className="mt-1">
          <p className="eyebrow px-2 pt-3 pb-1.5">Off the rail</p>
          <ul>
            {off.map(({ href, label }) => (
              <li key={href}>
                <button
                  onClick={() => show(href)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-faint transition hover:text-fg"
                >
                  {label}
                  <Plus size={13} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-auto flex items-center gap-1 pt-4">
        <button
          onClick={() => setEditingTabs((v) => !v)}
          className={`flex flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition ${
            editingTabs ? "bg-accent text-white" : "text-faint hover:bg-surface2 hover:text-fg"
          }`}
        >
          {editingTabs ? <Check size={15} /> : <Pencil size={15} />}
          {editingTabs ? "Done" : "Edit the rail"}
        </button>
        <button
          onClick={() => setShowSettings(true)}
          aria-label="Settings"
          className="rounded-lg p-2 text-faint transition hover:bg-surface2 hover:text-fg"
        >
          <Settings size={16} />
        </button>
      </div>

      {/* Whether this device is level with the others. Silence when there is
          nothing to say; a plan kept in one browser says nothing at all. */}
      {sync.on && (
        <button
          onClick={() => setShowSettings(true)}
          className={`flex w-full items-center gap-2 border-t border-edge px-4 py-2 text-left text-xs transition hover:bg-surface2 ${
            sync.clash ? "text-dangerink" : "text-faint"
          }`}
        >
          {sync.clash ? (
            <AlertTriangle size={12} className="shrink-0" />
          ) : sync.working ? (
            <RefreshCw size={12} className="shrink-0 animate-spin" />
          ) : (
            <Cloud size={12} className="shrink-0" />
          )}
          {sync.clash
            ? "Two copies disagree — choose one"
            : sync.working
              ? "Syncing…"
              : sync.dirty
                ? "Saving to your other devices…"
                : "Synced"}
        </button>
      )}
    </div>
  );

  return (
    <div className="flex h-screen">
      {/* The rail stands open on a wide screen and is a sheet below it. */}
      <aside className="hidden w-60 shrink-0 border-r border-edge bg-surface pane md:block">
        {rail}
      </aside>

      {railOpen && (
        <>
          <button
            aria-label="Close the menu"
            onClick={() => setRailOpen(false)}
            className="fixed inset-0 z-40 bg-scrim md:hidden"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 border-r border-edge bg-sheetsolid raise-2 md:hidden">
            {rail}
          </aside>
        </>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-edge px-3 py-2.5 md:hidden">
          <button
            onClick={() => setRailOpen(true)}
            aria-label="Menu"
            className="rounded-lg border border-edge bg-surface p-2 text-muted transition hover:text-fg"
          >
            <Menu size={17} />
          </button>
          <span className="display min-w-0 flex-1 truncate text-lg">
            {here?.label ?? "Life Plan"}
          </span>
          <button
            onClick={() => setShowSettings(true)}
            aria-label="Settings"
            className="rounded-lg border border-edge bg-surface p-2 text-muted transition hover:text-fg"
          >
            <Settings size={17} />
          </button>
        </header>

        <main className="min-h-0 flex-1">{children}</main>
      </div>

      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
    </div>
  );
}
