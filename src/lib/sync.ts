"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { allNotes, clearAllNotes, restoreNotes } from "./notes";
import { exportable, parsePlan, usePlan } from "./store";
import type { PlanState } from "./types";

/**
 * Syncing a whole plan between a person's own devices.
 *
 * The plan is one document, not a stream of edits, so this does not try to
 * merge. Merging would need a timestamp on every tick and a tombstone on
 * every deletion, and getting either wrong loses work quietly — which is the
 * one thing a plan must not do. Instead the copy on the server carries a
 * revision: a device pushes the revision it last saw, and the write only
 * lands if nothing else has written since. If something has, the push is
 * refused and the person is told, with the two choices spelled out, rather
 * than one device silently overwriting the other.
 *
 * In practice one person on two devices almost never collides. When they do,
 * they find out.
 */

const CONFIG_KEY = "life-plan-sync";
const STATE_KEY = "life-plan-sync-state";

/** Where this browser syncs to. Kept on the device, never in the repo. */
export interface SyncConfig {
  url: string;
  anonKey: string;
}

/** What this browser knows about the copy on the server. */
interface SyncState {
  revision: number;
  at: number;
}

export function readConfig(): SyncConfig | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SyncConfig>;
    return parsed.url && parsed.anonKey
      ? { url: parsed.url.trim().replace(/\/+$/, ""), anonKey: parsed.anonKey.trim() }
      : null;
  } catch {
    return null;
  }
}

export function writeConfig(config: SyncConfig | null): void {
  if (typeof localStorage === "undefined") return;
  if (config) localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  else localStorage.removeItem(CONFIG_KEY);
  client = null;
}

function readState(): SyncState {
  if (typeof localStorage === "undefined") return { revision: 0, at: 0 };
  try {
    return { revision: 0, at: 0, ...JSON.parse(localStorage.getItem(STATE_KEY) ?? "{}") };
  } catch {
    return { revision: 0, at: 0 };
  }
}

function writeState(state: SyncState): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function lastSync(): SyncState {
  return readState();
}

let client: SupabaseClient | null = null;

/**
 * The client, fetched the first time it is wanted. The library is a couple of
 * hundred kilobytes and only matters once a plan is being synced, so it is
 * not part of what every page has to load to draw a week.
 */
export async function supabase(): Promise<SupabaseClient | null> {
  if (client) return client;
  const config = readConfig();
  if (!config) return null;
  const { createClient } = await import("@supabase/supabase-js");
  client = createClient(config.url, config.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

/** Everything that makes up a plan, as one document. */
export interface Snapshot extends PlanState {
  noteBodies: Record<string, unknown>;
}

export async function takeSnapshot(): Promise<Snapshot> {
  return { ...exportable(usePlan.getState()), noteBodies: await allNotes() };
}

/**
 * Replaces everything with what came back from the server. The notes are
 * cleared first: a page deleted on the other device must not survive here
 * just because restoring only ever writes.
 */
export async function applySnapshot(snapshot: unknown): Promise<boolean> {
  const plan = parsePlan(JSON.stringify(snapshot));
  if (!plan) return false;
  const { noteBodies, ...state } = plan as typeof plan & { noteBodies?: Record<string, never> };
  await clearAllNotes();
  if (noteBodies) await restoreNotes(noteBodies);
  usePlan.getState().replaceAll(state as PlanState);
  return true;
}

export type PullResult =
  { ok: true; changed: boolean; revision: number } | { ok: false; reason: string };

/** Takes whatever is on the server, if it is newer than what is here. */
export async function pull(): Promise<PullResult> {
  const db = await supabase();
  if (!db) return { ok: false, reason: "No project configured." };
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return { ok: false, reason: "Not signed in." };

  const { data, error } = await db
    .from("plans")
    .select("revision, data")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error) return { ok: false, reason: error.message };
  if (!data) return { ok: true, changed: false, revision: 0 };

  const here = readState();
  if (data.revision === here.revision) {
    writeState({ revision: data.revision, at: Date.now() });
    return { ok: true, changed: false, revision: data.revision };
  }
  if (!(await applySnapshot(data.data))) return { ok: false, reason: "That copy is unreadable." };
  writeState({ revision: data.revision, at: Date.now() });
  return { ok: true, changed: true, revision: data.revision };
}

export type PushResult =
  | { ok: true; revision: number }
  | { ok: false; conflict: true; theirs: number }
  | { ok: false; conflict?: false; reason: string };

/**
 * Sends this device's plan up, but only if the server is still at the
 * revision this device last saw. `force` skips that check, for when the
 * person has been shown the clash and said to keep this copy.
 */
export async function push(force = false): Promise<PushResult> {
  const db = await supabase();
  if (!db) return { ok: false, reason: "No project configured." };
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return { ok: false, reason: "Not signed in." };

  const here = readState();
  const snapshot = await takeSnapshot();

  const { data: current, error: readErr } = await db
    .from("plans")
    .select("revision")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (readErr) return { ok: false, reason: readErr.message };

  const theirs = current?.revision ?? 0;
  if (!force && current && theirs !== here.revision) {
    return { ok: false, conflict: true, theirs };
  }

  const next = theirs + 1;
  const { error } = await db.from("plans").upsert(
    {
      user_id: auth.user.id,
      revision: next,
      updated_at: new Date().toISOString(),
      data: snapshot,
    },
    { onConflict: "user_id" },
  );
  if (error) return { ok: false, reason: error.message };

  writeState({ revision: next, at: Date.now() });
  return { ok: true, revision: next };
}

/** Forgets what this device knew, so the next pull takes the server's copy. */
export function forgetRevision(): void {
  writeState({ revision: -1, at: 0 });
}

/** The SQL the project needs, shown in Settings so it can be pasted in. */
export const SETUP_SQL = `create table if not exists plans (
  user_id uuid primary key references auth.users on delete cascade,
  revision bigint not null default 0,
  updated_at timestamptz not null default now(),
  data jsonb not null
);

alter table plans enable row level security;

create policy "own plan" on plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);`;
