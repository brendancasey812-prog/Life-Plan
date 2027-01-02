"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  ExternalLink,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  NOT_SYNCING,
  SETUP_SQL,
  TOKEN_URL,
  forgetRevision,
  onSyncChange,
  pull,
  push,
  syncSnapshot,
  writeConfig,
} from "@/lib/sync";

/**
 * Where the plan is kept so every device sees the same one.
 *
 * Two ways in, and the difference between them is only how much setting up
 * they ask for. A private gist wants one token and nothing else; the second
 * device wants the same token and finds the plan by itself. Supabase wants
 * an account, a project and a line of SQL, and gives a real row with real
 * auth in return.
 */
export function SyncPanel() {
  const snap = useSyncExternalStore(onSyncChange, syncSnapshot, () => NOT_SYNCING);
  const config = snap.config;
  const [kind, setKind] = useState<"gist" | "supabase">("gist");
  const [token, setToken] = useState("");
  const [url, setUrl] = useState("");
  const [anonKey, setAnonKey] = useState("");
  const [email, setEmail] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [clash, setClash] = useState(false);

  // Only Supabase has a sign-in of its own; a gist is signed in by its token.
  useEffect(() => {
    if (config?.kind !== "supabase") return;
    let alive = true;
    void (async () => {
      const { supabase } = await import("@/lib/sync");
      const db = await supabase();
      const { data } = (await db?.auth.getUser()) ?? { data: { user: null } };
      if (alive) setSignedIn(!!data.user);
    })();
    return () => {
      alive = false;
    };
  }, [config]);

  const when = snap.at
    ? new Date(snap.at).toLocaleString(undefined, {
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  async function run(what: "pull" | "push", force = false) {
    setBusy(what);
    setSaid(null);
    const out = what === "pull" ? await pull(force) : await push(force);
    setBusy(null);
    if (out.ok) {
      setClash(false);
      setSaid(
        what === "pull"
          ? "changed" in out && out.changed
            ? "Took the copy from your other device."
            : "Already up to date."
          : "Sent this device's plan up.",
      );
      return;
    }
    if ("conflict" in out && out.conflict) {
      setClash(true);
      setSaid(null);
      return;
    }
    setSaid(out.reason);
  }

  /* ── Not connected yet ───────────────────────────────────────────────── */
  if (!config) {
    return (
      <section>
        <Head />
        <div className="mt-3 flex items-center rounded-full border border-edge p-0.5">
          {(["gist", "supabase"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={`flex-1 rounded-full px-3 py-1.5 text-xs transition ${
                kind === k ? "bg-accentsoft font-medium text-accentink" : "text-faint hover:text-fg"
              }`}
            >
              {k === "gist" ? "GitHub · one step" : "Supabase"}
            </button>
          ))}
        </div>

        {kind === "gist" ? (
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (token.trim()) writeConfig({ kind: "gist", token: token.trim() });
            }}
          >
            <p className="text-sm text-muted">
              Your plan is kept in a private gist on your own GitHub account. Make a token with the{" "}
              <span className="font-medium">gist</span> box ticked and nothing else, then paste it
              here. On your other device, paste the same token — it finds the plan by itself.
            </p>
            <a
              href={TOKEN_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm text-accentink underline underline-offset-4"
            >
              Make a token <ExternalLink size={13} />
            </a>
            <input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="ghp_…"
              type="password"
              autoComplete="off"
              aria-label="GitHub token"
              className="w-full rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={!token.trim()}
              className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-40"
            >
              Connect
            </button>
            <p className="text-xs text-faint">
              The token stays in this browser and never leaves it except to talk to GitHub. It can
              read and write the gists on your account and nothing else — not your repositories.
            </p>
          </form>
        ) : (
          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim() && anonKey.trim())
                writeConfig({ kind: "supabase", url: url.trim(), anonKey: anonKey.trim() });
            }}
          >
            <p className="text-sm text-muted">
              Make a free project at supabase.com, run this in its SQL editor, then paste the
              project URL and the anon key from Settings → API.
            </p>
            <pre className="max-h-40 overflow-auto rounded-lg bg-surface2 p-3 text-[11px] leading-relaxed text-muted">
              {SETUP_SQL}
            </pre>
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://xxxx.supabase.co"
              aria-label="Project URL"
              className="w-full rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <input
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              placeholder="anon key"
              type="password"
              aria-label="Anon key"
              className="w-full rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={!url.trim() || !anonKey.trim()}
              className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-40"
            >
              Connect
            </button>
          </form>
        )}
      </section>
    );
  }

  /* ── Supabase, connected but not signed in ───────────────────────────── */
  if (config.kind === "supabase" && !signedIn) {
    return (
      <section>
        <Head />
        <form
          className="mt-3 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy("link");
            const { supabase } = await import("@/lib/sync");
            const db = await supabase();
            const { error } = (await db?.auth.signInWithOtp({
              email: email.trim(),
              options: { emailRedirectTo: window.location.href },
            })) ?? { error: { message: "No project." } };
            setBusy(null);
            setSaid(error ? error.message : "Check your email for the link.");
          }}
        >
          <p className="text-sm text-muted">Sign in to your project to start syncing.</p>
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            placeholder="you@example.com"
            aria-label="Email"
            className="w-full rounded-lg border border-edge bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={busy === "link"}
            className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-40"
          >
            {busy === "link" ? "Sending…" : "Email me a link"}
          </button>
        </form>
        {said && <p className="mt-2 text-xs text-faint">{said}</p>}
        <Disconnect />
      </section>
    );
  }

  /* ── Connected ───────────────────────────────────────────────────────── */
  return (
    <section>
      <Head on />
      <p className="mt-2 text-sm text-muted">
        {config.kind === "gist" ? "A private gist on your GitHub." : "Your Supabase project."}{" "}
        {snap.dirty
          ? "This device has changes still to send."
          : when
            ? `Last synced ${when}.`
            : "Not synced yet."}
      </p>
      <p className="mt-1 text-xs text-faint">
        It syncs by itself — when you open the app, when you come back to the tab, and a few seconds
        after you change something. These are here for when you want to be sure.
      </p>

      {clash && (
        <div className="mt-3 rounded-xl border border-dangerink/40 bg-dangersoft p-3">
          <p className="flex items-start gap-2 text-sm text-fg">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-dangerink" />
            Both copies have changed since they last agreed. Nothing has been overwritten — choose
            which one to keep.
          </p>
          <div className="mt-2.5 flex gap-2">
            <button
              onClick={() => {
                forgetRevision();
                void run("pull", true);
              }}
              className="flex-1 rounded-lg border border-edge bg-surface px-3 py-1.5 text-xs transition hover:bg-surface2"
            >
              Take the other one
            </button>
            <button
              onClick={() => void run("push", true)}
              className="flex-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-white transition hover:brightness-110"
            >
              Keep this one
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex gap-2">
        <button
          onClick={() => void run("pull")}
          disabled={!!busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-edge px-3 py-2 text-sm transition hover:bg-surface2 disabled:opacity-40"
        >
          {busy === "pull" ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <RefreshCw size={14} />
          )}
          Pull
        </button>
        <button
          onClick={() => void run("push")}
          disabled={!!busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition hover:brightness-110 disabled:opacity-40"
        >
          {busy === "push" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
          Push
        </button>
      </div>
      {said && <p className="mt-2 text-xs text-faint">{said}</p>}
      <Disconnect />
    </section>
  );
}

function Head({ on }: { on?: boolean }) {
  return (
    <h2 className="eyebrow flex items-center gap-2">
      {on ? (
        <Cloud size={14} className="text-accentink" />
      ) : (
        <CloudOff size={14} className="text-faint" />
      )}
      Sync
    </h2>
  );
}

function Disconnect() {
  return (
    <button
      onClick={() => writeConfig(null)}
      className="mt-3 text-xs text-faint underline underline-offset-4 transition hover:text-dangerink"
    >
      Disconnect this device
    </button>
  );
}
