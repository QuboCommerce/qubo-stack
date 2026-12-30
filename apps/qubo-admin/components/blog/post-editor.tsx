"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, ArrowLeft, ArrowRight, Globe, ImagePlus, Loader2, PencilLine, Plus, X } from "lucide-react";
import { addPostCategory } from "@/app/blog-actions";
import { RichText } from "@/components/blog/rich-text";
import { TagChip, TagInput } from "@/components/media/details";
import { QuickPick } from "@/components/media/quick-pick";
import { ProductThumb } from "@/components/products/product-thumb";
import { Field, Select, TextArea, TextInput } from "@/components/settings/controls";
import { Surface } from "@/components/settings/settings-group";
import { Button } from "@/components/ui/button";

type Picture = { assetId: string; url: string; alt?: string };

export type PostEditorValues = {
  title: string;
  slug: string;
  locale: string;
  excerpt: string;
  bodyHtml: string;
  cover: Picture | null;
  gallery: Picture[];
  categoryIds: string[];
  tags: string[];
  metaTitle: string;
  metaDescription: string;
};

type EditorProps = {
  site: { slug: string; id: string };
  initial: PostEditorValues;
  /** The formatted publish date; null for a draft. */
  live: { since: string } | null;
  /** Languages of the site; the choice is hidden when there is one. */
  locales: { code: string; name: string; prefix: string }[];
  categories: { id: string; name: string }[];
  tagSuggestions: string[];
  footer?: React.ReactNode;
};

const SLUG_MAX = 120;
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX);

const galleryJson = (items: Picture[]) => JSON.stringify(items.map(({ assetId, alt }) => ({ assetId, ...(alt ? { alt } : {}) })));

function Card({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Surface className="space-y-4">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </Surface>
  );
}

/**
 * The post form's interactive part, inside SettingsForm. Values it owns are mirrored into named
 * inputs, and changes made by buttons tell the form it is dirty. Discard is a native reset, which
 * React state does not follow, so the body remounts instead.
 */
export function PostEditor(props: EditorProps) {
  const anchor = useRef<HTMLInputElement>(null);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const form = anchor.current?.form;
    if (!form) return;
    const remount = () => setGeneration((g) => g + 1);
    form.addEventListener("reset", remount);
    return () => form.removeEventListener("reset", remount);
  }, []);
  return (
    <>
      <input ref={anchor} type="hidden" name="_editor" value={generation} />
      <EditorBody key={generation} {...props} />
    </>
  );
}

function EditorBody({ site, initial, live, locales, categories, tagSuggestions, footer }: EditorProps) {
  const t = useTranslations("blog.editor");
  const anchor = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [locale, setLocale] = useState(initial.locale);
  const [body, setBody] = useState(initial.bodyHtml);
  const [cover, setCover] = useState(initial.cover);
  const [gallery, setGallery] = useState(initial.gallery);
  const [picked, setPicked] = useState(initial.categoryIds);
  const [tags, setTags] = useState(initial.tags);
  const [metaTitle, setMetaTitle] = useState(initial.metaTitle);
  const [metaDescription, setMetaDescription] = useState(initial.metaDescription);

  // Button-driven changes fire no input event, so tell SettingsForm about them.
  const owned = JSON.stringify([body, cover?.assetId ?? "", galleryJson(gallery), picked, tags]);
  const seen = useRef(owned);
  useEffect(() => {
    if (seen.current === owned) return;
    seen.current = owned;
    anchor.current?.form?.dispatchEvent(new Event("change", { bubbles: true }));
  }, [owned]);

  const path = `${locales.find((l) => l.code === locale)?.prefix ?? ""}/blog/${slugify(slug || title) || "…"}`;

  return (
    <div className="grid items-start gap-4 @min-[64rem]:grid-cols-[minmax(0,1fr)_20rem] @min-[96rem]:grid-cols-[minmax(0,1fr)_24rem]">
      <input ref={anchor} type="hidden" name="bodyHtml" value={body} />
      <input type="hidden" name="coverAssetId" value={cover?.assetId ?? ""} />
      <input type="hidden" name="gallery" value={galleryJson(gallery)} />
      <input type="hidden" name="tags" value={JSON.stringify(tags)} />

      <div className="min-w-0 space-y-4">
        <Card title={t("cards.content")}>
          <Field label={t("fields.title")} htmlFor="title">
            <TextInput id="title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder={t("fields.titlePlaceholder")} />
          </Field>
          <Field label={t("fields.slug")} htmlFor="slug" hint={slug ? t("fields.slugHint", { path }) : t("fields.slugAuto", { path })}>
            <TextInput id="slug" name="slug" value={slug} onChange={(e) => setSlug(e.target.value)} maxLength={SLUG_MAX} placeholder={slugify(title)} className="font-mono" />
          </Field>
          {live && (slug !== initial.slug || locale !== initial.locale) && (
            <p role="status" className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[13px]">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
              {t("fields.slugLive")}
            </p>
          )}
          <Field label={t("fields.excerpt")} htmlFor="excerpt" hint={t("fields.excerptHint")}>
            <TextArea id="excerpt" name="excerpt" defaultValue={initial.excerpt} rows={3} maxLength={500} />
          </Field>
          <div className="space-y-1.5">
            <span className="block text-[13px] font-medium">{t("fields.body")}</span>
            <RichText site={site} initial={initial.bodyHtml} onChange={setBody} label={t("fields.body")} />
          </div>
        </Card>

        <Card title={t("cards.gallery")} description={t("gallery.hint")}>
          <Gallery site={site} items={gallery} setItems={setGallery} />
        </Card>

        <Card title={t("cards.seo")}>
          <Field label={t("fields.metaTitle")} htmlFor="metaTitle" hint={t("fields.length", { count: metaTitle.length, max: TITLE_MAX })}>
            <TextInput id="metaTitle" name="metaTitle" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} maxLength={120} placeholder={title} />
          </Field>
          <Field label={t("fields.metaDescription")} htmlFor="metaDescription" hint={t("fields.length", { count: metaDescription.length, max: DESCRIPTION_MAX })}>
            <TextArea id="metaDescription" name="metaDescription" value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} maxLength={320} rows={3} />
          </Field>
        </Card>
      </div>

      <div className="space-y-4">
        <StatusCard live={live} />
        {locales.length > 1 ? (
          <Surface>
            <Field label={t("fields.language")} htmlFor="locale">
              <Select id="locale" name="locale" value={locale} onChange={(e) => setLocale(e.target.value)}>
                {locales.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>
          </Surface>
        ) : (
          <input type="hidden" name="locale" value={locale} />
        )}
        <Cover site={site} cover={cover} setCover={setCover} />
        <Card title={t("cards.organise")}>
          <Categories site={site.slug} options={categories} picked={picked} setPicked={setPicked} />
          <div className="space-y-1.5" data-form-ignore>
            <span className="block text-[13px] font-medium">{t("fields.tags")}</span>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {tags.map((tag) => (
                  <TagChip key={tag} tag={tag} onRemove={() => setTags(tags.filter((x) => x !== tag))} />
                ))}
              </div>
            )}
            <TagInput
              suggestions={tagSuggestions.filter((s) => !tags.includes(s))}
              onAdd={(tag) => !tags.some((x) => x.toLowerCase() === tag.toLowerCase()) && setTags([...tags, tag])}
            />
          </div>
        </Card>
        {footer}
      </div>
    </div>
  );
}

/** Publish and unpublish save the form first, so what goes live is what is on screen. */
function StatusCard({ live }: { live: EditorProps["live"] }) {
  const t = useTranslations("blog.editor");
  const intent = useRef<HTMLInputElement>(null);
  // Not a submit button: Enter in a text field would press it and publish.
  const submit = (value: "publish" | "unpublish") => {
    const input = intent.current;
    if (!input?.form) return;
    input.value = value;
    input.form.requestSubmit();
    input.value = "";
  };
  return (
    <Card title={t("cards.status")}>
      <input ref={intent} type="hidden" name="intent" defaultValue="" />
      <p className="flex items-start gap-2 text-[13px]">
        {live ? <Globe className="mt-0.5 size-4 shrink-0 text-success" /> : <PencilLine className="mt-0.5 size-4 shrink-0 text-muted-foreground" />}
        <span>
          {live ? t("publish.liveNote") : t("publish.draftNote")}
          {live && <span className="block text-xs text-muted-foreground">{t("publish.since", { date: live.since })}</span>}
        </span>
      </p>
      <div className="space-y-1.5">
        <Button type="button" size="sm" variant={live ? "outline" : "default"} className="w-full" onClick={() => submit(live ? "unpublish" : "publish")}>
          {live ? t("publish.unpublish") : t("publish.publish")}
        </Button>
        <p className="text-xs text-muted-foreground">{live ? t("publish.unpublishHint") : t("publish.publishHint")}</p>
      </div>
    </Card>
  );
}

function Cover({ site, cover, setCover }: { site: EditorProps["site"]; cover: Picture | null; setCover: (p: Picture | null) => void }) {
  const t = useTranslations("blog.editor");
  const [open, setOpen] = useState(false);
  return (
    <Card title={t("cards.cover")} description={t("cover.hint")}>
      {cover ? (
        <div className="relative overflow-hidden rounded-lg border bg-muted/40">
          <div className="aspect-video">
            <ProductThumb src={cover.url} alt={cover.alt} label className="object-cover" />
          </div>
          <div className="absolute right-1.5 top-1.5 flex gap-1">
            <Button type="button" size="xs" variant="secondary" onClick={() => setOpen(true)}>
              {t("cover.replace")}
            </Button>
            <Button type="button" size="icon-xs" variant="secondary" onClick={() => setCover(null)} aria-label={t("cover.remove")}>
              <X />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-xs text-muted-foreground transition hover:bg-accent/40"
        >
          <ImagePlus className="size-5" />
          {t("cover.choose")}
        </button>
      )}
      <QuickPick
        open={open}
        onOpenChange={setOpen}
        site={site.slug}
        siteId={site.id}
        kind="image"
        lens="blog"
        title={t("cover.picker")}
        onPick={([item]) => item && setCover({ assetId: item.id, url: item.url, alt: item.alt })}
      />
    </Card>
  );
}

function Gallery({ site, items, setItems }: { site: EditorProps["site"]; items: Picture[]; setItems: (p: Picture[]) => void }) {
  const t = useTranslations("blog.editor.gallery");
  const [open, setOpen] = useState(false);
  const move = (i: number, by: -1 | 1) => {
    const next = [...items];
    const [item] = next.splice(i, 1);
    next.splice(i + by, 0, item!);
    setItems(next);
  };
  return (
    <>
      <ul className="grid grid-cols-3 gap-2 @min-[40rem]:grid-cols-5">
        {items.map((img, i) => (
          <li key={img.assetId} className="group relative">
            <div className="aspect-square overflow-hidden rounded-lg border bg-muted/40">
              <ProductThumb src={img.url} alt={img.alt} className="object-cover" />
            </div>
            <div className="absolute inset-x-1 bottom-1 flex justify-between transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
              <span className="flex gap-1">
                {i > 0 && (
                  <Button type="button" size="icon-xs" variant="secondary" onClick={() => move(i, -1)} aria-label={t("left")}>
                    <ArrowLeft />
                  </Button>
                )}
                {i < items.length - 1 && (
                  <Button type="button" size="icon-xs" variant="secondary" onClick={() => move(i, 1)} aria-label={t("right")}>
                    <ArrowRight />
                  </Button>
                )}
              </span>
              <Button type="button" size="icon-xs" variant="secondary" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label={t("remove")}>
                <X />
              </Button>
            </div>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-xs text-muted-foreground hover:bg-accent/40"
          >
            <ImagePlus className="size-5" />
            {t("add")}
          </button>
        </li>
      </ul>
      <QuickPick
        open={open}
        onOpenChange={setOpen}
        site={site.slug}
        siteId={site.id}
        kind="image"
        lens="blog"
        multiple
        title={t("picker")}
        onPick={(picked) => setItems([...items, ...picked.filter((p) => !items.some((i) => i.assetId === p.id)).map((p) => ({ assetId: p.id, url: p.url }))])}
      />
    </>
  );
}

function Categories({ site, options, picked, setPicked }: { site: string; options: EditorProps["categories"]; picked: string[]; setPicked: (ids: string[]) => void }) {
  const t = useTranslations("blog.editor");
  const [added, setAdded] = useState<EditorProps["categories"]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const all = [...options, ...added.filter((a) => !options.some((o) => o.id === a.id))];
  const add = () => {
    if (!name.trim() || busy) return;
    start(async () => {
      const res = await addPostCategory({ site, name });
      if ("error" in res) return setError(res.error);
      setError(null);
      setName("");
      setAdded((a) => [...a, res.category]);
      setPicked([...picked, res.category.id]);
    });
  };
  return (
    <fieldset className="space-y-1.5">
      <legend className="block text-[13px] font-medium">{t("fields.categories")}</legend>
      {all.length === 0 && <p className="text-xs text-muted-foreground">{t("categories.none")}</p>}
      <div className="max-h-56 space-y-1 overflow-y-auto">
        {all.map((c) => (
          <label key={c.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="categoryIds"
              value={c.id}
              checked={picked.includes(c.id)}
              onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((id) => id !== c.id))}
              className="size-4 accent-foreground"
            />
            {c.name}
          </label>
        ))}
      </div>
      <div className="flex gap-1" data-form-ignore>
        <TextInput
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            add();
          }}
          maxLength={80}
          placeholder={t("categories.new")}
          aria-label={t("categories.new")}
          className="h-7 text-xs"
        />
        <Button type="button" size="icon" variant="outline" className="size-7 shrink-0" onClick={add} disabled={busy} aria-label={t("categories.add")}>
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}
