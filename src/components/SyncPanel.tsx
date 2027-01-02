"use client";

import { useEffect, useState } from "react";
import { Check, Cloud, CloudOff, Loader2, RefreshCw, Upload } from "lucide-react";
import {
  SETUP_SQL,
  forgetRevision,
  lastSync,
  pull,
  push,
  readConfig,
  supabase,
  writeConfig,
} from "@/lib/sync";
import { mdy } from "@/lib/dates";

type Busy = null | "pull" | "push";

/**
 * Where a plan is kept so every device sees the same one. It is the person's
 * own project: the address and the public key live on the device, never in
 * the repository, so the site that is served carries nobody's credentials.
 */
export function SyncPanel() {
  const [config, setConfig] = useState(() => readConfig());
  const [url, setUrl] = useState(config?.url ?? "");
  const [key, setKey] = useState(config?.anonKey ?? "");
  const [email, setEmail] = useState("");
  const [who, setWho] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [clash, setClash] = useState<number | null>(null);
  const [at, setAt] = useState(() => lastSync());

  useEffect(() => {
    let stop: (() => void) | undefined;
    let live = true;
    void supabase().then((db) => {
      if (!db || !live) return;
      db.auth.getUser().then(({ data }) => live && setWho(data.user?.email ?? null));
      const { data: sub } = db.auth.onAuthStateChange((_event, session) =>
        setWho(session?.user?.email ?? null),
      );
      stop = () => sub.subscription.unsubscribe();
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [config]);

  const done = (message: string) => {
    setSaid(message);
    setAt(lastSync());
    setBusy(null);
  };

  return (
    <section>
      <h3 className="flex items-center gap-2 text-sm font-medium">
        {who ? <Cloud size={15} className="text-accentink" /> : <CloudOff size={15} />} Sync
      </h3>

      {!config ? (
        <>
          <p className="mt-1 text-xs text-faint">
            Keeps one plan across your devices, in a database only you can read. Make a free
            Supabase project, run the SQL below in its SQL editor, then paste the project URL and
            the anon key from Settings → API.
          </p>
          <pre className="mt-2 max-h-36 overflow-auto rounded-lg border border-edge bg-surface2 p-2.5 text-[11px] leading-relaxed text-muted">
            {SETUP_SQL}
          </pre>
          <div className="mt-2 grid gap-2">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://xxxx.supabase.co"
              className="rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="anon public key"
              className="rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <button
              onClick={() => {
                if (!url.trim() || !key.trim()) return;
                writeConfig({ url, anonKey: key });
                setConfig(readConfig());
              }}
              className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110"
            >
              Connect
            </button>
          </div>
        </>
      ) : !who ? (
        <>
          <p className="mt-1 text-xs text-faint">
            Sign in with your email — the link it sends is the whole login, there is no password.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const db = await supabase();
              if (!db || !email.trim()) return;
              setBusy("pull");
              const { error } = await db.auth.signInWithOtp({
                email: email.trim(),
                options: { emailRedirectTo: window.location.href },
              });
              setBusy(null);
              setSaid(error ? error.message : "Check your email for the link.");
            }}
            className="mt-2 flex gap-2"
          >
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="min-w-0 flex-1 rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={busy !== null}
              className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-50"
            >
              Send link
            </button>
          </form>
          <button
            onClick={() => {
              writeConfig(null);
              setConfig(null);
            }}
            className="mt-2 text-xs text-faint underline underline-offset-4 transition hover:text-fg"
          >
            Use a different project
          </button>
        </>
      ) : (
        <>
          <p className="mt-1 text-xs text-faint">
            Signed in as {who}.{" "}
            {at.at
              ? `Last synced ${mdy(new Date(at.at))}, revision ${at.revision}.`
              : "Not synced yet."}
          </p>

          {clash !== null ? (
            <div className="mt-2 rounded-lg border border-dangerink/40 bg-dangersoft p-3">
              <p className="text-xs text-dangerink">
                This plan changed on another device (revision {clash}; this one last saw{" "}
                {at.revision}). Nothing has been overwritten.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  onClick={async () => {
                    setBusy("pull");
                    forgetRevision();
                    const result = await pull();
                    setClash(null);
                    done(result.ok ? "Took the other device's copy." : result.reason);
                  }}
                  className="rounded-lg border border-edge px-3 py-1.5 text-xs transition hover:bg-surface2"
                >
                  Take theirs
                </button>
                <button
                  onClick={async () => {
                    setBusy("push");
                    const result = await push(true);
                    setClash(null);
                    done(
                      result.ok
                        ? "Kept this device's copy."
                        : "reason" in result
                          ? result.reason
                          : "Failed.",
                    );
                  }}
                  className="rounded-lg border border-edge px-3 py-1.5 text-xs transition hover:bg-surface2"
                >
                  Keep this one
                </button>
              </div>
            </div>
          ) : null}

          <div className="mt-2 flex flex-wrap gap-2">
            <button
              onClick={async () => {
                setBusy("pull");
                const result = await pull();
                done(
                  result.ok
                    ? result.changed
                      ? "Brought this device up to date."
                      : "Already up to date."
                    : result.reason,
                );
              }}
              disabled={busy !== null}
              className="flex items-center gap-1.5 rounded-lg border border-edge px-3 py-2 text-sm transition hover:bg-surface2 disabled:opacity-50"
            >
              {busy === "pull" ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              Pull
            </button>
            <button
              onClick={async () => {
                setBusy("push");
                const result = await push();
                if (!result.ok && result.conflict) {
                  setClash(result.theirs);
                  setBusy(null);
                  setSaid(null);
                  return;
                }
                done(result.ok ? "Sent this device's plan up." : result.reason);
              }}
              disabled={busy !== null}
              className="flex items-center gap-1.5 rounded-lg border border-edge px-3 py-2 text-sm transition hover:bg-surface2 disabled:opacity-50"
            >
              {busy === "push" ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Upload size={14} />
              )}
              Push
            </button>
            <button
              onClick={async () => {
                await (await supabase())?.auth.signOut();
                setWho(null);
              }}
              className="rounded-lg border border-edge px-3 py-2 text-sm text-muted transition hover:bg-surface2"
            >
              Sign out
            </button>
          </div>
        </>
      )}

      {said && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <Check size={12} /> {said}
        </p>
      )}
    </section>
  );
}
