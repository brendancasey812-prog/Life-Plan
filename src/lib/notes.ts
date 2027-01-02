"use client";

import { idbClear, idbDelete, idbEntries, idbGet, idbPutAll, idbSet } from "./idb";
import { outlineOf } from "./outline";
import type { NoteBody, NoteMeta, TreeId } from "./types";

/** Note keys namespace what the page is attached to. */
export const bubbleNoteKey = (tree: TreeId, id: string) => `bubble:${tree}:${id}`;
export const weekNoteKey = (age: number, week: number) => `week:${age}:${week}`;
export const pageNoteKey = (id: string) => `page:${id}`;
/** A day's own page, keyed by its date. */
export const dayNoteKey = (iso: string) => `day:${iso}`;

/**
 * The standing weekly goals. The only page attached to nothing: one list of
 * what every week should hold, rather than a page per week, so the Overview
 * card and every week of the grid are looking at the same one.
 */
export const WEEKLY_GOALS_KEY = "weekly";

export const EMPTY_NOTE: NoteBody = {
  html: "",
  text: "",
  images: 0,
  gallery: [],
  updatedAt: 0,
};

/** Fills in anything a page saved by an older version is missing. */
function normalise(body: NoteBody | undefined): NoteBody | undefined {
  return body && { ...EMPTY_NOTE, ...body, gallery: body.gallery ?? [] };
}

export function readNote(key: string): Promise<NoteBody | undefined> {
  return idbGet<NoteBody>(key).then(normalise);
}

export function writeNote(key: string, body: NoteBody): Promise<unknown> {
  return idbSet(key, body);
}

/**
 * Merges a change into a page. The written text and the picture boxes are
 * edited from different places — sometimes on screen at the same time — so
 * each saves only its own part rather than the whole record.
 */
export async function updateNote(key: string, patch: Partial<NoteBody>): Promise<NoteBody> {
  const current = (await readNote(key)) ?? EMPTY_NOTE;
  const next: NoteBody = { ...current, ...patch, updatedAt: Date.now() };
  await writeNote(key, next);
  return next;
}

/**
 * Adds lines to a page as unticked checklist items, skipping any the page
 * already carries. They join the page's last checklist if it has one, so a
 * list that is added to stays one list.
 */
/**
 * Adds one goal to a page, under the heading it belongs to — so a goal typed
 * on the weekly page lands in its own category and counts towards it, rather
 * than at the bottom of the page under whatever happens to be last.
 *
 * The text goes in as text, never as markup: these pages render what is
 * stored, and a goal is something a person typed.
 */
export async function appendUnder(
  key: string,
  heading: string | null,
  line: string,
): Promise<NoteBody | null> {
  const text = line.trim();
  if (!text || typeof DOMParser === "undefined") return null;
  const current = (await readNote(key)) ?? EMPTY_NOTE;
  const doc = new DOMParser().parseFromString(current.html, "text/html");

  const item = doc.createElement("li");
  item.setAttribute("data-checked", "false");
  item.setAttribute("data-type", "taskItem");
  const label = doc.createElement("label");
  const box = doc.createElement("input");
  box.type = "checkbox";
  label.append(box, doc.createElement("span"));
  const holder = doc.createElement("div");
  const para = doc.createElement("p");
  para.textContent = text;
  holder.append(para);
  item.append(label, holder);

  /** The task list that belongs to a heading, made if it has none yet. */
  const listFor = (name: string): Element | null => {
    const wanted = name.trim().toLowerCase();
    for (const head of Array.from(doc.querySelectorAll("h1, h2, h3, h4"))) {
      if (head.textContent?.trim().toLowerCase() !== wanted) continue;
      let at = head.nextElementSibling;
      while (at && !/^h[1-4]$/i.test(at.tagName)) {
        if (at.tagName === "UL" && at.getAttribute("data-type") === "taskList") return at;
        at = at.nextElementSibling;
      }
      const made = doc.createElement("ul");
      made.setAttribute("data-type", "taskList");
      head.after(made);
      return made;
    }

    // The page has never been written on, so the heading it belongs under
    // does not exist yet. Make it, rather than dropping the goal at the
    // bottom of the page under whatever happens to be last.
    const head = doc.createElement("h3");
    head.textContent = name;
    const made = doc.createElement("ul");
    made.setAttribute("data-type", "taskList");
    doc.body.append(head, made);
    return made;
  };

  const lists = doc.querySelectorAll('ul[data-type="taskList"]');
  const into =
    (heading ? listFor(heading) : null) ?? (lists.length ? lists[lists.length - 1] : null);

  if (into) into.append(item);
  else {
    const made = doc.createElement("ul");
    made.setAttribute("data-type", "taskList");
    made.append(item);
    doc.body.append(made);
  }

  // The page's plain text has to move with its markup: `updateNote` merges
  // what it is given, and a page whose text still says it is empty reads as
  // empty everywhere that summarises it.
  return updateNote(key, {
    html: doc.body.innerHTML,
    text: [current.text.trimEnd(), text].filter(Boolean).join("\n"),
  });
}

export async function appendTasks(key: string, lines: string[]): Promise<NoteBody | null> {
  const current = (await readNote(key)) ?? EMPTY_NOTE;
  const have = current.text.toLowerCase();
  const missing = lines.filter((line) => !have.includes(line.toLowerCase()));
  if (!missing.length) return null;

  const items = missing
    .map(
      (line) =>
        `<li data-checked="false" data-type="taskItem"><label><input type="checkbox"><span></span></label><div><p>${line}</p></div></li>`,
    )
    .join("");

  let html: string;
  const doc =
    typeof DOMParser === "undefined"
      ? null
      : new DOMParser().parseFromString(current.html, "text/html");
  const lists = doc?.querySelectorAll('ul[data-type="taskList"]');
  const last = lists?.length ? lists[lists.length - 1] : null;
  if (doc && last) {
    last.insertAdjacentHTML("beforeend", items);
    html = doc.body.innerHTML;
  } else {
    html = `${current.html}<ul data-type="taskList">${items}</ul>`;
  }

  const text = [current.text.trimEnd(), ...missing].filter(Boolean).join("\n");
  return updateNote(key, { html, text });
}

export function deleteNotes(keys: string[]): Promise<void> {
  return idbDelete(keys);
}

export function allNotes(): Promise<Record<string, NoteBody>> {
  return idbEntries<NoteBody>();
}

export function restoreNotes(notes: Record<string, NoteBody>): Promise<void> {
  return idbPutAll(notes);
}

export function clearAllNotes(): Promise<unknown> {
  return idbClear();
}

/** Every picture on the page, inline ones and pinned ones together. */
export function pictureCount(body: NoteBody): number {
  return body.images + (body.gallery?.length ?? 0);
}

/** What the main store keeps about a page — null once nothing is left on it. */
export function metaOf(body: NoteBody): NoteMeta | null {
  const pictures = pictureCount(body);
  const text = body.text ?? "";
  if (!text.trim() && pictures === 0) return null;
  const outline = outlineOf(body.html ?? "", text);
  // A goal page opens laid out under its headings. Until something is written
  // under one of them the page is still empty, and a card or a list that says
  // otherwise is listing furniture.
  if (pictures === 0 && outline.length > 0 && !outline.some((item) => item.checkable)) return null;
  return {
    excerpt: excerptOf(text),
    outline,
    images: pictures,
    updatedAt: body.updatedAt,
  };
}

export function excerptOf(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}
