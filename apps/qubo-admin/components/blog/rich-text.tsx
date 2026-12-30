"use client";

import { useRef, useState } from "react";
import { EditorContent, mergeAttributes, Node, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import { Bold, Captions, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Quote, Redo2, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { QuickPick } from "@/components/media/quick-pick";
import { cn } from "@qubo/shared/utils";

/** A picture on its own line. The attributes are the ones the post sanitiser keeps. */
const PostImage = Node.create({
  name: "image",
  group: "block",
  draggable: true,
  addAttributes: () => ({ src: { default: null }, alt: { default: "" }, title: { default: null }, width: { default: null }, height: { default: null } }),
  parseHTML: () => [{ tag: "img[src]" }],
  renderHTML: ({ HTMLAttributes }) => ["img", mergeAttributes(HTMLAttributes)],
});

/** Tiptap keeps an empty paragraph after a final image or quote; it is not content. */
const htmlOf = (editor: Editor) => (editor.isEmpty ? "" : editor.getHTML().replace(/(<p><\/p>)+$/, ""));

/** Body of a post: headings, lists, links, quotes and library images. `onChange` only fires for edits, never for loading. */
export function RichText({
  site,
  initial,
  onChange,
  label,
}: {
  site: { slug: string; id: string };
  initial: string;
  onChange: (html: string) => void;
  label: string;
}) {
  const t = useTranslations("blog.editor.body");
  const loaded = useRef("");
  const editor = useEditor({
    immediatelyRender: false,
    content: initial,
    extensions: [
      StarterKit.configure({
        // The post title is the page's h1. The toolbar offers h2 and h3; deeper levels survive in imported text.
        heading: { levels: [2, 3, 4, 5, 6] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", protocols: ["page", "product"], HTMLAttributes: { target: null, rel: null } },
      }),
      Placeholder.configure({ placeholder: () => t("placeholder") }),
      PostImage,
    ],
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label, class: "qb-rich qb-rich-post min-h-72 px-4 py-3 text-[15px] leading-relaxed outline-none" },
      // A disabled fieldset does not stop a contenteditable, and what is typed during a save would be lost.
      handleDOMEvents: Object.fromEntries(
        ["keydown", "beforeinput", "paste", "drop"].map((type) => [
          type,
          (view: { dom: HTMLElement }, event: Event) => {
            if (!view.dom.closest("fieldset:disabled")) return false;
            event.preventDefault();
            return true;
          },
        ]),
      ),
    },
    onCreate: ({ editor }) => void (loaded.current = htmlOf(editor)),
    onUpdate: ({ editor }) => {
      const html = htmlOf(editor);
      onChange(html === loaded.current ? initial : html);
    },
  });

  return (
    <div className="rounded-lg border bg-background focus-within:ring-2 focus-within:ring-ring/40">
      {editor ? <Toolbar editor={editor} site={site} /> : <div className="h-10 border-b" />}
      {editor ? <EditorContent editor={editor} /> : <div className="min-h-72" />}
    </div>
  );
}

function Toolbar({ editor, site }: { editor: Editor; site: { slug: string; id: string } }) {
  const t = useTranslations("blog.editor.body");
  const [picking, setPicking] = useState(false);
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      link: e.isActive("link"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      image: e.isActive("image"),
    }),
  });
  const link = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const href = window.prompt(t("linkPrompt"), prev ?? "https://")?.trim();
    if (href === undefined) return;
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!href || href === "https://") chain.unsetLink().run();
    else if (prev === undefined && editor.state.selection.empty) chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).unsetMark("link").run();
    else chain.setLink({ href }).run();
  };
  const describe = () => {
    const alt = window.prompt(t("altPrompt"), (editor.getAttributes("image").alt as string) ?? "");
    if (alt !== null) editor.chain().focus().updateAttributes("image", { alt: alt.trim() }).run();
  };
  const tools = [
    { key: "h2", icon: Heading2, on: on.h2, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { key: "h3", icon: Heading3, on: on.h3, run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { key: "bold", icon: Bold, on: on.bold, run: () => editor.chain().focus().toggleBold().run() },
    { key: "italic", icon: Italic, on: on.italic, run: () => editor.chain().focus().toggleItalic().run() },
    { key: "link", icon: Link2, on: on.link, run: link },
    { key: "bulletList", icon: List, on: on.bulletList, run: () => editor.chain().focus().toggleBulletList().run() },
    { key: "orderedList", icon: ListOrdered, on: on.orderedList, run: () => editor.chain().focus().toggleOrderedList().run() },
    { key: "quote", icon: Quote, on: on.quote, run: () => editor.chain().focus().toggleBlockquote().run() },
    { key: "image", icon: ImagePlus, on: false, run: () => setPicking(true) },
    ...(on.image ? [{ key: "alt" as const, icon: Captions, on: false, run: describe }] : []),
    { key: "undo", icon: Undo2, on: false, run: () => editor.chain().focus().undo().run() },
    { key: "redo", icon: Redo2, on: false, run: () => editor.chain().focus().redo().run() },
  ] as const;
  return (
    <div role="toolbar" aria-label={t("toolbar")} className="sticky top-0 z-10 flex flex-wrap gap-0.5 rounded-t-lg border-b bg-background px-1.5 py-1">
      {tools.map(({ key, icon: Icon, on, run }) => (
        <button
          key={key}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={run}
          aria-pressed={on}
          aria-label={t(key)}
          title={t(key)}
          className={cn("grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground", on && "bg-accent text-foreground")}
        >
          <Icon className="size-4" />
        </button>
      ))}
      <QuickPick
        open={picking}
        onOpenChange={setPicking}
        site={site.slug}
        siteId={site.id}
        kind="image"
        lens="blog"
        multiple
        title={t("imagePicker")}
        onPick={(items) =>
          editor
            .chain()
            .focus()
            .insertContent(items.map(({ url, alt, width, height }) => ({ type: "image", attrs: { src: url, alt, width, height } })))
            .run()
        }
      />
    </div>
  );
}
