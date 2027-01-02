"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import {
  Bold,
  Check,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Maximize2,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { imageFilesFrom, toStoredImage } from "@/lib/image";
import { EMPTY_NOTE, metaOf, readNote, updateNote } from "@/lib/notes";
import { usePlan } from "@/lib/store";
import type { NoteBody } from "@/lib/types";

/** How long to wait after the last keystroke before writing the page. */
const SAVE_DELAY = 700;

/** Adds a width to the stock image node, so pictures can be sized in place. */
const SizedImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null as string | null,
        parseHTML: (el: HTMLElement) => el.style.width || null,
        renderHTML: (attrs: Record<string, unknown>) =>
          attrs.width ? { style: `width:${attrs.width}` } : {},
      },
    };
  },
});

type SaveState = "idle" | "saving" | "saved";

/** The markup a section is laid out as: a heading with a line ready under it. */
function sectionHtml(name: string): string {
  return (
    `<h3>${name}</h3><ul data-type="taskList"><li data-checked="false" data-type="taskItem">` +
    `<label><input type="checkbox"><span></span></label><div><p></p></div></li></ul>`
  );
}

export function NoteEditor({
  noteKey,
  placeholder,
  sections,
  template,
}: {
  noteKey: string;
  placeholder: string;
  /**
   * Headings to lay the page out under, applied whenever `token` changes, and
   * on a page with nothing on it when `auto` is set. It goes through the open
   * editor rather than the stored page: the editor holds the document while it
   * is open, and would write over anything put under it.
   */
  sections?: { names: string[]; token: number; auto?: boolean };
  /** What a page with nothing on it starts as, in place of bare headings. */
  template?: string;
}) {
  const setNoteMeta = usePlan((s) => s.setNoteMeta);
  const [loaded, setLoaded] = useState<{ key: string; body: NoteBody } | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [imageSelected, setImageSelected] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    readNote(noteKey)
      .then((body) => live && setLoaded({ key: noteKey, body: body ?? EMPTY_NOTE }))
      .catch(() => live && setLoaded({ key: noteKey, body: EMPTY_NOTE }));
    return () => {
      live = false;
    };
  }, [noteKey]);

  // Keying off the note means switching pages shows the spinner again rather
  // than a flash of the previous page's content.
  const body = loaded?.key === noteKey ? loaded.body : null;

  if (!body) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-faint">
        <Loader2 className="animate-spin" size={18} />
      </div>
    );
  }

  return (
    <Surface
      // Remount on a different page so the editor starts from that page's
      // content rather than being fed into an existing document.
      key={noteKey}
      noteKey={noteKey}
      initial={body}
      placeholder={placeholder}
      sections={sections}
      template={template}
      setNoteMeta={setNoteMeta}
      saveState={saveState}
      setSaveState={setSaveState}
      imageSelected={imageSelected}
      setImageSelected={setImageSelected}
      fileRef={fileRef}
    />
  );
}

function Surface({
  noteKey,
  initial,
  placeholder,
  sections,
  template,
  setNoteMeta,
  saveState,
  setSaveState,
  imageSelected,
  setImageSelected,
  fileRef,
}: {
  noteKey: string;
  initial: NoteBody;
  placeholder: string;
  sections?: { names: string[]; token: number; auto?: boolean };
  template?: string;
  setNoteMeta: ReturnType<typeof usePlan.getState>["setNoteMeta"];
  saveState: SaveState;
  setSaveState: (s: SaveState) => void;
  imageSelected: boolean;
  setImageSelected: (v: boolean) => void;
  fileRef: React.RefObject<HTMLInputElement | null>;
}) {
  const editorRef = useRef<Editor | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(
    (editor: Editor) => {
      let images = 0;
      editor.state.doc.descendants((node) => {
        if (node.type.name === "image") images++;
      });
      // Merged rather than overwritten, so the page's picture boxes survive.
      void updateNote(noteKey, { html: editor.getHTML(), text: editor.getText(), images })
        .then((body) => {
          setNoteMeta(noteKey, metaOf(body));
          setSaveState("saved");
        })
        .catch(() => setSaveState("idle"));
    },
    [noteKey, setNoteMeta, setSaveState],
  );

  const insertImages = useCallback(async (files: File[]) => {
    for (const file of files) {
      try {
        const src = await toStoredImage(file);
        editorRef.current?.chain().focus().setImage({ src }).run();
      } catch {
        // A file the browser cannot decode is simply skipped.
      }
    }
  }, []);

  const editor = useEditor({
    // Next renders this page on the server first; the editor is client-only.
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      SizedImage.configure({ allowBase64: true }),
      Highlight,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder }),
    ],
    content: initial.html,
    editorProps: {
      attributes: { class: "note-body outline-none" },
      handlePaste: (_view, event) => {
        const files = imageFilesFrom(event.clipboardData);
        if (!files.length) return false;
        event.preventDefault();
        void insertImages(files);
        return true;
      },
      handleDrop: (_view, event) => {
        const files = imageFilesFrom((event as DragEvent).dataTransfer);
        if (!files.length) return false;
        event.preventDefault();
        void insertImages(files);
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => save(ed), SAVE_DELAY);
    },
    onSelectionUpdate: ({ editor: ed }) => setImageSelected(ed.isActive("image")),
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  // Only the headings the page does not already carry, so laying it out twice
  // adds nothing and anything written stays where it is.
  const token = sections?.token ?? 0;
  // The count a page opens with counts as already applied: stepping to the
  // next week or month must not lay that page out because the button was
  // pressed on the last one.
  const applied = useRef(token);

  // An empty page opens already laid out, rather than waiting to be asked.
  useEffect(() => {
    if (!editor || !sections?.auto || !sections.names.length) return;
    if (editor.getText().trim()) return;
    const start = template ?? sections.names.map(sectionHtml).join("");
    editor.chain().focus("end").insertContent(start).run();
    // Once, when the editor for this page is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  useEffect(() => {
    if (!token || !editor || token === applied.current || !sections?.names.length) return;
    applied.current = token;
    const have = new Set<string>();
    editor.state.doc.descendants((node) => {
      if (node.type.name === "heading") have.add(node.textContent.trim().toLowerCase());
    });
    const missing = sections.names.filter((name) => !have.has(name.trim().toLowerCase()));
    if (!missing.length) return;
    editor.chain().focus("end").insertContent(missing.map(sectionHtml).join("")).run();
    // `sections` is rebuilt every render; the token is what says to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, editor]);

  // Leaving the page mid-edit must not drop the last few keystrokes.
  useEffect(() => {
    return () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      if (editorRef.current) save(editorRef.current);
    };
  }, [save]);

  if (!editor) return null;

  const setWidth = (width: string | null) =>
    editor.chain().focus().updateAttributes("image", { width }).run();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-edge px-3 py-2">
        {/* One row that scrolls, rather than a block that reflows and shoves
            the save state onto a line of its own in a narrow column. */}
        <div className="flex flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Tool
            on={editor.isActive("bold")}
            label="Bold"
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={15} />
          </Tool>
          <Tool
            on={editor.isActive("italic")}
            label="Italic"
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={15} />
          </Tool>
          <Tool
            on={editor.isActive("underline")}
            label="Underline"
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon size={15} />
          </Tool>
          <Tool
            on={editor.isActive("strike")}
            label="Strikethrough"
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough size={15} />
          </Tool>
          <Tool
            on={editor.isActive("highlight")}
            label="Highlight"
            onClick={() => editor.chain().focus().toggleHighlight().run()}
          >
            <Highlighter size={15} />
          </Tool>

          <Divider />

          <Tool
            on={editor.isActive("heading", { level: 1 })}
            label="Heading"
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          >
            <Heading1 size={15} />
          </Tool>
          <Tool
            on={editor.isActive("heading", { level: 2 })}
            label="Subheading"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          >
            <Heading2 size={15} />
          </Tool>

          <Divider />

          <Tool
            on={editor.isActive("bulletList")}
            label="Bulleted list"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List size={15} />
          </Tool>
          <Tool
            on={editor.isActive("orderedList")}
            label="Numbered list"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={15} />
          </Tool>
          <Tool
            on={editor.isActive("taskList")}
            label="Checklist"
            onClick={() => editor.chain().focus().toggleTaskList().run()}
          >
            <CheckSquare size={15} />
          </Tool>
          <Tool
            on={editor.isActive("blockquote")}
            label="Quote"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Quote size={15} />
          </Tool>
          <Tool
            on={editor.isActive("codeBlock")}
            label="Code"
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          >
            <Code size={15} />
          </Tool>
          <Tool label="Divider" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
            <Minus size={15} />
          </Tool>

          <Divider />

          <Tool
            on={editor.isActive("link")}
            label="Link"
            onClick={() => {
              const previous = editor.getAttributes("link").href as string | undefined;
              const href = window.prompt("Link address", previous ?? "https://");
              if (href === null) return;
              if (!href.trim()) editor.chain().focus().unsetLink().run();
              else editor.chain().focus().setLink({ href: href.trim() }).run();
            }}
          >
            <Link2 size={15} />
          </Tool>
          <Tool label="Add a picture" onClick={() => fileRef.current?.click()}>
            <ImagePlus size={15} />
          </Tool>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              void insertImages([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />

          <Divider />

          <Tool label="Undo" onClick={() => editor.chain().focus().undo().run()}>
            <Undo2 size={15} />
          </Tool>
          <Tool label="Redo" onClick={() => editor.chain().focus().redo().run()}>
            <Redo2 size={15} />
          </Tool>

          {imageSelected && (
            <>
              <Divider />
              <span className="pl-1 text-xs text-faint">Picture</span>
              <Tool label="Small picture" onClick={() => setWidth("40%")}>
                <span className="text-xs">S</span>
              </Tool>
              <Tool label="Medium picture" onClick={() => setWidth("70%")}>
                <span className="text-xs">M</span>
              </Tool>
              <Tool label="Full-width picture" onClick={() => setWidth(null)}>
                <Maximize2 size={14} />
              </Tool>
              <Tool
                label="Remove picture"
                onClick={() => editor.chain().focus().deleteSelection().run()}
              >
                <Trash2 size={14} />
              </Tool>
            </>
          )}
        </div>

        <span className="flex shrink-0 items-center gap-1.5 text-xs text-faint">
          {saveState === "saving" && <Loader2 className="animate-spin" size={13} />}
          {saveState === "saved" && <Check size={13} />}
          {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : ""}
        </span>
      </div>

      <div
        className="min-h-0 flex-1 cursor-text overflow-y-auto px-5 py-5 sm:px-8"
        onClick={(e) => {
          // Clicking the empty space below the text should put the caret at
          // the end, the way a page of paper behaves.
          if (e.target === e.currentTarget) editor.chain().focus("end").run();
        }}
      >
        <EditorContent editor={editor} className="mx-auto max-w-4xl" />
      </div>
    </div>
  );
}

function Tool({
  on,
  label,
  onClick,
  children,
}: {
  on?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      // Without this the button takes focus on press and the editor loses its
      // selection, so the next thing typed lands nowhere.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 transition ${
        on ? "bg-accentsoft text-accentink" : "text-muted hover:bg-surface2 hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-1 h-5 w-px bg-surface2" />;
}
