"use client";

/** One line of a page: a paragraph, a bullet, or a checklist item. */
export interface OutlineItem {
  text: string;
  /** Whether it is ticked. Undefined for a line that cannot carry a box. */
  done?: boolean;
  /** False for a heading, quote or code block, which stay as they are. */
  checkable: boolean;
}

/** How many lines of a page the index keeps, and how long each may be. */
const MAX_ITEMS = 20;
const MAX_TEXT = 120;

/** Blocks that can hold a goal, and blocks that are structure around one. */
const GOAL_BLOCKS = new Set(["p"]);
const OTHER_BLOCKS = new Set(["h1", "h2", "h3", "blockquote", "pre"]);

type Kind = "task" | "item" | "para" | "other";

function clip(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > MAX_TEXT ? `${flat.slice(0, MAX_TEXT - 1)}…` : flat;
}

/**
 * Walks a page's blocks in order, keeping the element behind each line so a
 * caller can tick the same one it rendered. Checklist state lives in the HTML
 * (`data-checked` on the item), which is why this reads the markup rather than
 * the plain text — the text alone cannot say what is ticked.
 */
function walk(root: Element): { item: OutlineItem; el: Element; kind: Kind }[] {
  const out: { item: OutlineItem; el: Element; kind: Kind }[] = [];
  for (const el of Array.from(root.children)) {
    const tag = el.tagName.toLowerCase();
    if (tag === "ul" || tag === "ol") {
      for (const li of Array.from(el.children)) {
        if (li.tagName.toLowerCase() !== "li") continue;
        const text = clip(li.textContent ?? "");
        if (!text) continue;
        const checked = li.getAttribute("data-checked");
        out.push(
          checked === null
            ? { item: { text, done: false, checkable: true }, el: li, kind: "item" }
            : { item: { text, done: checked === "true", checkable: true }, el: li, kind: "task" },
        );
      }
    } else if (GOAL_BLOCKS.has(tag) || OTHER_BLOCKS.has(tag)) {
      const text = clip(el.textContent ?? "");
      if (!text) continue;
      const goal = GOAL_BLOCKS.has(tag);
      out.push({
        item: { text, ...(goal ? { done: false } : {}), checkable: goal },
        el,
        kind: goal ? "para" : "other",
      });
    }
    if (out.length >= MAX_ITEMS) break;
  }
  return out.slice(0, MAX_ITEMS);
}

function parse(html: string): Document | null {
  if (typeof DOMParser === "undefined") return null;
  return new DOMParser().parseFromString(html, "text/html");
}

/** The page as a list of lines, in the order they appear. */
export function outlineOf(html: string, fallbackText = ""): OutlineItem[] {
  const doc = parse(html);
  if (!doc) {
    // No DOM to parse with; the plain text still gives the lines, just not
    // which of them are ticked.
    return fallbackText
      .split(/\n+/)
      .map((line) => clip(line))
      .filter(Boolean)
      .slice(0, MAX_ITEMS)
      .map((text) => ({ text, done: false, checkable: true }));
  }
  return walk(doc.body).map((e) => e.item);
}

/** The shape Tiptap stores a checklist item in. */
function makeTaskItem(doc: Document, innerHtml: string, checked: boolean): HTMLElement {
  const li = doc.createElement("li");
  li.setAttribute("data-checked", String(checked));
  li.setAttribute("data-type", "taskItem");

  const label = doc.createElement("label");
  const box = doc.createElement("input");
  box.setAttribute("type", "checkbox");
  if (checked) box.setAttribute("checked", "checked");
  label.append(box, doc.createElement("span"));

  const body = doc.createElement("div");
  body.innerHTML = /^\s*<(p|h[1-6]|blockquote|pre)\b/i.test(innerHtml)
    ? innerHtml
    : `<p>${innerHtml}</p>`;

  li.append(label, body);
  return li;
}

function setChecked(li: Element, checked: boolean): void {
  li.setAttribute("data-checked", String(checked));
  const box = li.querySelector('input[type="checkbox"]');
  if (!box) return;
  if (checked) box.setAttribute("checked", "checked");
  else box.removeAttribute("checked");
}

/**
 * Unticks every line on a page, for a standing list starting its week again.
 * Returns null when there was nothing ticked to clear.
 */
export function clearOutlineTicks(html: string): string | null {
  const doc = parse(html);
  if (!doc) return null;
  const ticked = Array.from(doc.querySelectorAll('li[data-checked="true"]'));
  if (!ticked.length) return null;
  for (const li of ticked) setChecked(li, false);
  return doc.body.innerHTML;
}

/**
 * Ticks or unticks the line at `index`, returning the page's new HTML.
 *
 * A line that is not a checklist item yet becomes one, so the tick has
 * somewhere to live that every other view of the page can read: a paragraph
 * turns into a one-item checklist, and a bulleted list turns into a checklist
 * with only the ticked item checked. Headings, quotes and code blocks are
 * left alone — they are not goals.
 *
 * Returns null if the line cannot carry a box, or if `expected` no longer
 * matches, which means the page changed since the caller last read it.
 */
export function toggleOutlineItem(html: string, index: number, expected: string): string | null {
  const doc = parse(html);
  if (!doc) return null;

  const entry = walk(doc.body)[index];
  if (!entry || !entry.item.checkable) return null;
  if (entry.item.text !== clip(expected)) return null;

  const done = !entry.item.done;

  if (entry.kind === "task") {
    setChecked(entry.el, done);
    return doc.body.innerHTML;
  }

  if (entry.kind === "para") {
    const list = doc.createElement("ul");
    list.setAttribute("data-type", "taskList");
    list.append(makeTaskItem(doc, entry.el.outerHTML, done));
    entry.el.replaceWith(list);
    return doc.body.innerHTML;
  }

  // A plain bullet: the whole list becomes a checklist, since a list cannot
  // be half one kind and half the other.
  const list = entry.el.parentElement;
  if (!list) return null;
  list.setAttribute("data-type", "taskList");
  for (const li of Array.from(list.children)) {
    if (li.tagName.toLowerCase() !== "li") continue;
    list.replaceChild(makeTaskItem(doc, li.innerHTML, li === entry.el ? done : false), li);
  }
  return doc.body.innerHTML;
}

/**
 * A page's plain text, the way the editor would give it: one line a block.
 *
 * `updateNote` merges what it is handed and recomputes nothing, so a change
 * that rewrites the markup has to hand back the text as well. Leaving it
 * behind was a real bug once: the page's summary still claimed the old
 * wording, and a page whose goals had all been removed went on reporting
 * them.
 */
export function plainTextOf(html: string): string {
  const doc = parse(html);
  if (!doc) return "";
  const lines: string[] = [];
  const read = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === "ul" || tag === "ol") read(child);
      else lines.push((child.textContent ?? "").replace(/\s+/g, " ").trim());
    }
  };
  read(doc.body);
  return lines.filter(Boolean).join("\n");
}

/** The text of one line, wherever the markup keeps it. */
function writeText(entry: { el: Element; kind: Kind }, next: string): void {
  if (entry.kind === "task") {
    const body = entry.el.querySelector("div") ?? entry.el;
    const para = body.querySelector("p") ?? body;
    para.textContent = next;
    return;
  }
  entry.el.textContent = next;
}

/**
 * Renames the line at `index`, keeping what it is — a ticked checklist item
 * stays ticked, a bullet stays a bullet. Returns the page's new markup and
 * text, or null if the page has changed since the caller read it.
 */
export function renameOutlineItem(
  html: string,
  index: number,
  expected: string,
  next: string,
): { html: string; text: string } | null {
  const doc = parse(html);
  if (!doc) return null;
  const entry = walk(doc.body)[index];
  const wanted = next.replace(/\s+/g, " ").trim();
  if (!entry || !wanted) return null;
  if (entry.item.text !== clip(expected)) return null;
  writeText(entry, wanted);
  const out = doc.body.innerHTML;
  return { html: out, text: plainTextOf(out) };
}

/**
 * Takes the line at `index` off the page. A list left with nothing in it
 * goes too, so removing the last goal under a heading does not leave an
 * empty list behind for the editor to put a cursor in.
 */
export function removeOutlineItem(
  html: string,
  index: number,
  expected: string,
): { html: string; text: string } | null {
  const doc = parse(html);
  if (!doc) return null;
  const entry = walk(doc.body)[index];
  if (!entry) return null;
  if (entry.item.text !== clip(expected)) return null;
  const list = entry.el.parentElement;
  entry.el.remove();
  if (list && /^(ul|ol)$/i.test(list.tagName) && !list.querySelector("li")) list.remove();
  const out = doc.body.innerHTML;
  return { html: out, text: plainTextOf(out) };
}
