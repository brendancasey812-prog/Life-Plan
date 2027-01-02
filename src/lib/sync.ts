"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { allNotes, clearAllNotes, restoreNotes } from "./notes";
import { exportable, parsePlan, usePlan } from "./store";
import type { PlanState } from "./types";

/**
 * Keeping one plan on every device a person uses.
 *
 * The plan is one document, not a stream of edits, so this does not merge.
 * Merging would need a timestamp on every tick and a tombstone on every
 * deletion, and getting either wrong loses work quietly — the one thing a
 * plan must not do. Instead the copy out there carries a revision: a device
 * sends the revision it last saw, and the write only lands if nothing has
 * written since. When something has, nobody is overwritten and the person is
 * shown both choices.
 *
 * Two places to keep it, because the setup cost is the whole problem. A
 * private GitHub gist needs one token and nothing else — no new account, no
 * database, no SQL — and is the one to reach for. Supabase is the thorough
 * option: a real row with real auth, worth the setup if the plan grows past
 * what a gist should hold.
 */

const CONFIG_KEY = "life-plan-sync";
const STATE_KEY = "life-plan-sync-state";

export type SyncConfig =
  | { kind: "gist"; token: string; gistId?: string }
  | { kind: "supabase"; url: string; anonKey: string };

/** What this browser knows about the copy out there. */
interface SyncState {
  /** The revision this device last agreed with. */
  revision: number;
  /** When it last talked to the server. */
  at: number;
  /** Whether this device has changes the server has not seen. */
  dirty: boolean;
}

const NOTHING: SyncState = { revision: 0, at: 0, dirty: false };

export function readConfig(): SyncConfig | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    // A config saved before there was a choice of where to keep it is a
    // Supabase one; it predates the field that says so.
    if (parsed.kind === "gist")
      return parsed.token ? { kind: "gist", token: parsed.token, gistId: parsed.gistId } : null;
    return parsed.url && parsed.anonKey
      ? {
          kind: "supabase",
          url: parsed.url.trim().replace(/\/+$/, ""),
          anonKey: parsed.anonKey.trim(),
        }
      : null;
  } catch {
    return null;
  }
}

export function writeConfig(config: SyncConfig | null): void {
  if (typeof localStorage === "undefined") return;
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  else {
    localStorage.removeItem(CONFIG_KEY);
    localStorage.removeItem(STATE_KEY);
  }
  client = null;
  announce();
}

function readState(): SyncState {
  if (typeof localStorage === "undefined") return NOTHING;
  try {
    return { ...NOTHING, ...JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}") };
  } catch {
    return NOTHING;
  }
}

function writeState(patch: Partial<SyncState>): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STATE_KEY, JSON.stringify({ ...readState(), ...patch }));
  announce();
}

export function lastSync(): SyncState {
  return readState();
}

/**
 * True while this module is the one changing the plan. A pull rewrites the
 * whole store, which looks exactly like the person editing it — without this
 * every pull would mark the device as having unsent changes of its own.
 */
let quiet = false;

/** Marks this device as holding something the server has not seen. */
export function markDirty(): void {
  if (!quiet && !readState().dirty) writeState({ dirty: true });
}

/** Whether a pull or a push is in flight, so two do not overlap. */
let working = false;
export function isWorking(): boolean {
  return working;
}

/**
 * Where syncing stands, as one value that only changes when something does.
 * React reads it through `useSyncExternalStore`, which wants the same object
 * back until there is news — so it is built once here and rebuilt on every
 * announcement, rather than on every render.
 */
export interface SyncSnapshot extends SyncState {
  config: SyncConfig | null;
  working: boolean;
}

/** What the server renders, where there is no browser to ask. */
export const NOT_SYNCING: SyncSnapshot = { ...NOTHING, config: null, working: false };

let snapshot: SyncSnapshot | null = null;

function compute(): SyncSnapshot {
  return { ...readState(), config: readConfig(), working };
}

export function syncSnapshot(): SyncSnapshot {
  return (snapshot ??= compute());
}

const WATCHERS = new Set<() => void>();
export function onSyncChange(fn: () => void): () => void {
  WATCHERS.add(fn);
  return () => WATCHERS.delete(fn);
}
function announce() {
  snapshot = compute();
  for (const fn of WATCHERS) fn();
}

/* ── What a plan is, as one document ───────────────────────────────────── */

export interface Snapshot extends PlanState {
  noteBodies: Record<string, unknown>;
}

export async function takeSnapshot(): Promise<Snapshot> {
  return { ...exportable(usePlan.getState()), noteBodies: await allNotes() };
}

/**
 * Replaces everything with what came back. The notes are cleared first: a
 * page deleted on the other device must not survive here just because
 * restoring only ever writes.
 */
export async function applySnapshot(snapshot: unknown): Promise<boolean> {
  const plan = parsePlan(JSON.stringify(snapshot));
  if (!plan) return false;
  const { noteBodies, ...state } = plan as typeof plan & { noteBodies?: Record<string, never> };
  quiet = true;
  try {
    await clearAllNotes();
    if (noteBodies) await restoreNotes(noteBodies);
    usePlan.getState().replaceAll(state as PlanState);
  } finally {
    quiet = false;
  }
  return true;
}

/* ── A private gist ────────────────────────────────────────────────────── */

const GIST_API = "https://api.github.com";
const GIST_FILE = "life-plan.json";
/** How the plan's own gist is known, so a second device finds it by itself. */
export const GIST_MARK = "Life Plan — synced plan. Do not delete or rename.";

async function gh(token: string, path: string, init?: RequestInit): Promise<Response> {
  return fetch(GIST_API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

interface GistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}
interface Gist {
  id: string;
  description?: string;
  files?: Record<string, GistFile>;
}

/** This plan's gist, found by its mark when the id is not known yet. */
async function findGist(token: string): Promise<string | null> {
  const res = await gh(token, "/gists?per_page=100");
  if (!res.ok) throw new Error(await reason(res));
  const list = (await res.json()) as Gist[];
  return list.find((g) => g.description === GIST_MARK)?.id ?? null;
}

async function reason(res: Response): Promise<string> {
  if (res.status === 401) return "That token was refused. Check it is right and not expired.";
  if (res.status === 403)
    return "GitHub refused the request. The token may not have the gist scope.";
  if (res.status === 404)
    return "That gist is gone. Sign out and connect again to start a new one.";
  try {
    const body = (await res.json()) as { message?: string };
    return body.message ?? `GitHub said ${res.status}.`;
  } catch {
    return `GitHub said ${res.status}.`;
  }
}

async function gistRead(
  config: Extract<SyncConfig, { kind: "gist" }>,
): Promise<{ revision: number; data: unknown; gistId: string } | null> {
  const id = config.gistId ?? (await findGist(config.token));
  if (!id) return null;
  const res = await gh(config.token, `/gists/${id}`);
  if (!res.ok) throw new Error(await reason(res));
  const gist = (await res.json()) as Gist;
  const file = gist.files?.[GIST_FILE];
  if (!file) return null;
  // A file over a megabyte comes back cut short with a link to the whole of
  // it; a plan with photographs in it passes that line easily.
  const text =
    file.truncated && file.raw_url ? await (await fetch(file.raw_url)).text() : file.content;
  if (!text) return null;
  const parsed = JSON.parse(text) as { revision?: number; data?: unknown };
  return { revision: parsed.revision ?? 0, data: parsed.data, gistId: id };
}

async function gistWrite(
  config: Extract<SyncConfig, { kind: "gist" }>,
  revision: number,
  data: unknown,
): Promise<string> {
  const body = JSON.stringify({
    description: GIST_MARK,
    public: false,
    files: { [GIST_FILE]: { content: JSON.stringify({ revision, data }) } },
  });
  const id = config.gistId ?? (await findGist(config.token));
  const res = id
    ? await gh(config.token, `/gists/${id}`, { method: "PATCH", body })
    : await gh(config.token, "/gists", { method: "POST", body });
  if (!res.ok) throw new Error(await reason(res));
  const gist = (await res.json()) as Gist;
  if (gist.id !== config.gistId) writeConfig({ ...config, gistId: gist.id });
  return gist.id;
}

/* ── Supabase ──────────────────────────────────────────────────────────── */

let client: SupabaseClient | null = null;

/**
 * The client, fetched the first time it is wanted. The library is a couple of
 * hundred kilobytes and only matters once a plan is being synced, so it is
 * not part of what every page loads to draw a week.
 */
export async function supabase(): Promise<SupabaseClient | null> {
  if (client) return client;
  const config = readConfig();
  if (config?.kind !== "supabase") return null;
  const { createClient } = await import("@supabase/supabase-js");
  client = createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

async function sbUser() {
  const db = await supabase();
  if (!db) return null;
  const { data } = await db.auth.getUser();
  return data.user ? { db, id: data.user.id } : null;
}

/* ── What the app calls ────────────────────────────────────────────────── */

export type PullResult =
  | { ok: true; changed: boolean; revision: number }
  | { ok: false; conflict?: boolean; reason: string };

/** Takes whatever is out there, if this device has nothing of its own at risk. */
export async function pull(force = false): Promise<PullResult> {
  const config = readConfig();
  if (!config) return { ok: false, reason: "Not connected." };
  if (working) return { ok: false, reason: "Already syncing." };
  const here = readState();

  working = true;
  try {
    const out = config.kind === "gist" ? await gistRead(config) : await sbRead();
    if (!out) return { ok: true, changed: false, revision: here.revision };
    if (out.revision === here.revision) {
      writeState({ at: Date.now() });
      return { ok: true, changed: false, revision: out.revision };
    }
    // Something newer is out there and this device has unsent changes of its
    // own. Taking the other copy would throw this one away without asking.
    if (here.dirty && !force) {
      return { ok: false, conflict: true, reason: "Both copies have changed." };
    }
    if (!(await applySnapshot(out.data))) return { ok: false, reason: "That copy is unreadable." };
    writeState({ revision: out.revision, at: Date.now(), dirty: false });
    return { ok: true, changed: true, revision: out.revision };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "Could not reach it." };
  } finally {
    working = false;
    announce();
  }
}

async function sbRead(): Promise<{ revision: number; data: unknown } | null> {
  const who = await sbUser();
  if (!who) throw new Error("Not signed in.");
  const { data, error } = await who.db
    .from("plans")
    .select("revision, data")
    .eq("user_id", who.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { revision: data.revision as number, data: data.data } : null;
}

export type PushResult =
  | { ok: true; revision: number }
  | { ok: false; conflict: true; theirs: number }
  | { ok: false; conflict?: false; reason: string };

/**
 * Sends this device's plan up, but only if the copy out there is still at the
 * revision this device last saw. `force` skips that check, for when the
 * person has been shown the clash and said to keep this one.
 */
export async function push(force = false): Promise<PushResult> {
  const config = readConfig();
  if (!config) return { ok: false, reason: "Not connected." };
  if (working) return { ok: false, reason: "Already syncing." };
  const here = readState();

  working = true;
  try {
    const snapshot = await takeSnapshot();
    const out = config.kind === "gist" ? await gistRead(config) : await sbRead();
    const theirs = out?.revision ?? 0;
    if (!force && out && theirs !== here.revision) return { ok: false, conflict: true, theirs };

    const next = theirs + 1;
    if (config.kind === "gist") await gistWrite(config, next, snapshot);
    else await sbWrite(next, snapshot);
    writeState({ revision: next, at: Date.now(), dirty: false });
    return { ok: true, revision: next };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "Could not reach it." };
  } finally {
    working = false;
    announce();
  }
}

async function sbWrite(revision: number, data: unknown): Promise<void> {
  const who = await sbUser();
  if (!who) throw new Error("Not signed in.");
  const { error } = await who.db
    .from("plans")
    .upsert(
      { user_id: who.id, revision, updated_at: new Date().toISOString(), data },
      { onConflict: "user_id" },
    );
  if (error) throw new Error(error.message);
}

/** Forgets what this device knew, so the next pull takes the other copy. */
export function forgetRevision(): void {
  writeState({ revision: -1, at: 0, dirty: false });
}

/** Where to make the token, already asking for the one scope it needs. */
export const TOKEN_URL =
  "https://github.com/settings/tokens/new?scopes=gist&description=Life+Plan+sync";

/** The SQL a Supabase project needs, shown so it can be pasted in. */
export const SETUP_SQL = `create table if not exists plans (
  user_id uuid primary key references auth.users on delete cascade,
  revision bigint not null default 0,
  updated_at timestamptz not null default now(),
  data jsonb not null
);

alter table plans enable row level security;

create policy "own plan" on plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);`;
