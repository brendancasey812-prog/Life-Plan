"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { usePlan } from "./store";
import {
  NOT_SYNCING,
  lastSync,
  markDirty,
  onSyncChange,
  pull,
  push,
  readConfig,
  syncSnapshot,
} from "./sync";

/** How long to wait after the last change before sending it up. */
const SETTLE = 4000;

export interface SyncStatus {
  on: boolean;
  /** This device has changes still to send. */
  dirty: boolean;
  /** A pull or push is in flight. */
  working: boolean;
  /** The two copies disagree and nobody has been overwritten. */
  clash: boolean;
  at: number;
}

/**
 * Keeps the plan level with the other devices without being asked.
 *
 * It pulls when the app opens and whenever the tab is come back to, which is
 * the moment a person has just put one device down and picked another up. It
 * pushes a few seconds after the last change, rather than on every keystroke,
 * and once more as the tab goes away.
 *
 * It never settles a clash by itself. If both copies have moved on, both are
 * left exactly as they are and the status says so — Settings is where one is
 * chosen.
 */
export function useAutoSync(): SyncStatus {
  const snap = useSyncExternalStore(onSyncChange, syncSnapshot, () => NOT_SYNCING);
  const [clash, setClash] = useState(false);

  useEffect(() => {
    if (!readConfig()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;

    const sendUp = async () => {
      if (gone || !readConfig()) return;
      const out = await push();
      if (!gone) setClash(!out.ok && "conflict" in out && !!out.conflict);
    };
    const takeDown = async () => {
      if (gone || !readConfig()) return;
      const out = await pull();
      if (gone) return;
      const stuck = !out.ok && "conflict" in out && !!out.conflict;
      setClash(stuck);
      // A change made with no signal is only ever sent by the next change,
      // which may not come for days. Coming back and finding nothing new is
      // the moment to send what this device has been holding.
      if (out.ok && !stuck && lastSync().dirty) await sendUp();
    };

    void takeDown();

    // Every change to the plan counts, whoever made it; the ones syncing
    // makes itself are filtered out inside `markDirty`.
    const unsubscribe = usePlan.subscribe(() => {
      markDirty();
      clearTimeout(timer);
      timer = setTimeout(() => void sendUp(), SETTLE);
    });

    const onVisible = () => {
      if (document.visibilityState === "visible") void takeDown();
      else void sendUp();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", takeDown);
    window.addEventListener("online", takeDown);

    return () => {
      gone = true;
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", takeDown);
      window.removeEventListener("online", takeDown);
    };
  }, []);

  return { on: !!snap.config, dirty: snap.dirty, working: snap.working, at: snap.at, clash };
}
