import { baseCss, builtInThemes, hmFroidTheme, IntroSchema, woosterTheme } from "@qubo/stylekit";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  applyTranslations,
  blockCatalog,
  blockCategories,
  blueprintNode,
  collectAssetIds,
  collectTranslatableStrings,
  embedOf,
  instantiate,
  library,
  decorRanges,
  hashText,
  migrateDocument,
  registry,
  resolveBodyLinks,
  toJsonSchema,
  toPuckConfig,
  validateDocument,
  walkNodes,
  type DocumentData,
  type RenderMetadata,
  type SlotNode,
} from "../index";
import { QuboRender } from "../render";
import { pageFrame, pageKinds, pageSettings, type PageSettings } from "../page-settings";
import { introScript, stagedIntroScript, ThemeRoot } from "../theme";
import { ChatWidget } from "../library/chat";
import { IconGlyph } from "../library/icons";
import { createEditorConfig } from "../editor";
import { hmFroidHomeFixture, sampleImages, sampleProducts, withSampleMedia } from "../fixtures";

const doc = (...content: SlotNode[]): DocumentData => ({ root: { props: { title: "Test" } }, content });

const everyBlockAndPreset = () =>
  library.flatMap((def) => [instantiate(registry, def.name), ...def.presets.map((p) => instantiate(registry, def.name, { preset: p.id }))]);

describe("registry", () => {
  it("has unique names, descriptions and known categories", () => {
    expect(library.length).toBeGreaterThanOrEqual(45);
    for (const def of library) {
      expect(def.name).toMatch(/^[A-Z][A-Za-z0-9]+$/);
      expect(def.description.length).toBeGreaterThan(10);
      expect(Object.keys(blockCategories)).toContain(def.category);
    }
  });

  it("filters by capability", () => {
    const names = registry.list({ capabilities: [] }).map((d) => d.name);
    expect(names).not.toContain("ProductGrid");
    expect(names).not.toContain("PostList");
    expect(registry.list({ capabilities: ["commerce"] }).map((d) => d.name)).toContain("ProductGrid");
  });

  it("sections get the chrome group with per-section overrides", () => {
    const hero = registry.get("Hero")!;
    const bar = registry.get("AnnouncementBar")!;
    expect((hero.defaults as Record<string, any>).section.spacingTop).toEqual({ base: "2xl" });
    expect((bar.defaults as Record<string, any>).section.spacingTop).toEqual({ base: "2xs" });
    expect((registry.get("Faq")!.defaults as Record<string, any>).section.spacingTop).toEqual({ base: "xl" });
    expect("section" in registry.get("Heading")!.defaults).toBe(false);
  });
});

describe("documents", () => {
  it("every block and preset instantiates into a valid document", () => {
    const data = doc(...everyBlockAndPreset());
    expect(validateDocument(data, registry)).toEqual([]);
  });

  it("instantiate assigns unique ids to nested slot children", () => {
    const hero = instantiate(registry, "Hero");
    const ids: string[] = [];
    walkNodes(doc(hero), registry, ({ node }) => ids.push(node.props.id as string));
    expect(ids.length).toBeGreaterThan(4);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("validate reports bad props and unknown blocks", () => {
    const issues = validateDocument(
      doc({ type: "Heading", props: { id: "h1", level: "h9" } }, { type: "Nope", props: { id: "x" } }),
      registry,
    );
    expect(issues.map((i) => i.type)).toEqual(expect.arrayContaining(["Heading", "Nope"]));
  });

  it("migrate fills defaults for sparse props", () => {
    const { data, changed } = migrateDocument(doc({ type: "Faq", props: { id: "f1" } }), registry);
    expect(changed).toBe(true);
    const props = data.content[0]!.props as Record<string, any>;
    expect(props._v).toBe(2);
    expect(props.items).toHaveLength(3);
    expect(props.section.width).toEqual({ base: "content" });
    expect(validateDocument(data, registry)).toEqual([]);
  });
});

describe("translations & assets", () => {
  const faq = instantiate(registry, "Faq", {
    props: { header: { title: "Questions" }, items: [{ question: "Hours?", answer: "9 to 5" }] },
  });
  const img = instantiate(registry, "Image", { props: { image: { assetId: "asset-1", alt: "Cold room" } } });
  const data = doc(faq, img);

  it("collects translatable strings including alt text", () => {
    const strings = collectTranslatableStrings(data, registry);
    const paths = strings.map((s) => s.path);
    expect(paths).toEqual(expect.arrayContaining(["header.title", "items.0.question", "items.0.answer", "image.alt"]));
    expect(strings.every((s) => s.sourceHash.length > 0)).toBe(true);
  });

  it("applies translations without touching the source", () => {
    const id = faq.props.id as string;
    const out = applyTranslations(data, registry, [
      { nodeId: id, path: "header.title", value: "Questions fréquentes" },
      { nodeId: id, path: "items.0.question", value: "Heures ?" },
    ]);
    const props = out.content[0]!.props as Record<string, any>;
    expect(props.header.title).toBe("Questions fréquentes");
    expect(props.items[0].question).toBe("Heures ?");
    expect((data.content[0]!.props as Record<string, any>).header.title).toBe("Questions");
  });

  it("collects asset ids", () => {
    expect(collectAssetIds(data, registry)).toEqual(["asset-1"]);
  });
});

describe("rendering", () => {
  it("renders every block and preset server-side with every built-in theme", () => {
    const data = doc(...everyBlockAndPreset());
    for (const theme of Object.values(builtInThemes)) {
      const html = renderToString(
        <QuboRender registry={registry} data={data} metadata={{ theme, site: { id: "s", type: "store", capabilities: ["commerce", "blog"] } }} />,
      );
      expect(html).toContain(`data-theme="${theme.id}"`);
      expect(html).toContain("qb-section");
    }
  });

  it("emits section chrome attributes and resolves links", () => {
    const hero = instantiate(registry, "Hero", {
      props: { section: { scheme: "polar-night", anchorId: "top", edges: { bottom: "wave" } } },
    });
    const html = renderToString(<QuboRender registry={registry} data={doc(hero)} metadata={{ theme: hmFroidTheme }} />);
    expect(html).toContain('id="top"');
    expect(html).toContain('data-scheme="polar-night"');
    expect(html).toContain('data-edge-side="bottom"');
    expect(html).toContain('href="/contact"');
    expect(html).toContain("--qb-color-"); // theme CSS inlined
    expect(html).toContain(".qb-grid"); // block CSS inlined
  });

  describe("section shape", () => {
    const cards = { ...hmFroidTheme, frame: { ...hmFroidTheme.frame, mode: "cards" as const } };
    const tag = (theme: typeof hmFroidTheme, type: string, section: Record<string, unknown> = {}) => {
      const html = renderToString(<QuboRender registry={registry} data={doc({ type, props: { id: "x", section } })} metadata={{ theme }} />);
      return html.match(new RegExp(`<section[^>]*data-block="${type}"[^>]*>`))![0];
    };

    it("follows the frame unless the section picks its own", () => {
      expect(tag(hmFroidTheme, "Hero")).not.toMatch(/data-shape|data-corners|data-clip/);
      expect(tag(cards, "Hero")).toContain('data-shape="card"');
      expect(tag(cards, "Hero", { shape: "band" })).not.toContain("data-shape");
      expect(tag(hmFroidTheme, "Hero", { shape: "card" })).toContain('data-shape="card"');
    });

    it("keeps the site header a band unless it is told otherwise", () => {
      expect(tag(cards, "SiteHeader")).not.toContain("data-shape");
      expect(tag(cards, "SiteHeader", { shape: "bare" })).toContain('data-shape="bare"');
    });

    it("keeps full width content off the screen edge only when asked", () => {
      const full = { width: { base: "full" } }, stepped = { width: { base: "full", lg: "content" } };
      expect(tag(cards, "Hero", full)).not.toContain("data-inset");
      expect(tag(cards, "Hero", { ...full, inset: true })).toContain('data-inset="true"');
      expect(tag(cards, "Hero", { inset: true })).not.toContain("data-inset");
      expect(tag(cards, "Hero", stepped)).toContain("--qb-r-gutter:0px");
      expect(tag(cards, "Hero", { ...stepped, inset: true })).toContain("--qb-r-gutter:var(--qb-gap-sm)");
    });

    it("lets one card choose its corners, its side space and to join the card above", () => {
      expect(tag(cards, "Hero")).not.toMatch(/section-radius|data-gutter|data-join/);
      const own = { radius: { base: { px: 12 } }, gutter: "none", join: "previous" };
      expect(tag(cards, "Hero", own)).toMatch(/data-gutter="none" data-join="true".*--qb-section-radius:12px/);
      expect(tag(cards, "Hero", { ...own, shape: "band" })).not.toMatch(/section-radius|data-gutter|data-join/);
      expect(tag(cards, "Hero", { radius: { base: null, lg: { step: "lg" } } })).toMatch(/--qb-r-section-radius:initial.*--qb-r-section-radius-lg:var\(--qb-radius-lg\)/);
    });

    it("gives a card the default scheme so the canvas never shows through it", () => {
      expect(tag(cards, "Hero")).toContain(`data-scheme="${cards.defaultScheme}"`);
      expect(tag(cards, "Hero", { shape: "bare" })).not.toContain("data-scheme");
      expect(tag(cards, "Hero", { shape: "bare", scheme: "graphite" })).toContain('data-scheme="graphite"');
    });

    it("rounds the chosen sides and clips unless art may overflow", () => {
      expect(tag(cards, "Hero")).toMatch(/data-clip="true"/);
      expect(tag(cards, "Hero")).not.toContain("data-corners");
      expect(tag(cards, "Hero", { corners: { top: true, bottom: false } })).toContain('data-corners="top"');
      expect(tag(cards, "Hero", { corners: { top: false, bottom: false } })).toContain('data-corners="none"');
      expect(tag(cards, "Hero", { clip: false })).not.toContain("data-clip");
    });
  });

  it("paints the page with the canvas scheme of the frame", () => {
    const theme = { ...hmFroidTheme, frame: { ...hmFroidTheme.frame, mode: "cards" as const, canvasScheme: "graphite" } };
    expect(renderToString(<ThemeRoot theme={theme}>x</ThemeRoot>)).toMatch(/^<div data-theme="hm-froid" data-scheme="graphite" data-frame="cards"/);
    expect(renderToString(<ThemeRoot theme={hmFroidTheme}>x</ThemeRoot>)).toContain(`data-scheme="${hmFroidTheme.defaultScheme}" data-frame="bands"`);
  });

  describe("surfaces", () => {
    const layers = (html: string) => [...html.matchAll(/class="qb-surface-layer" data-surface="([^"]+)" data-layer="(\d)"/g)].map((m) => `${m[1]}/${m[2]}`);
    const render = (node: SlotNode) => renderToString(<QuboRender registry={registry} data={doc(node)} metadata={{ theme: hmFroidTheme }} />);

    it("paints a section between its texture and its effect", () => {
      const html = render({ type: "Hero", props: { id: "x", section: { background: { gradient: "glow", texture: "brushed-lines", surface: "grain-sand" }, effect: "first-snow" } } });
      expect(layers(html)).toEqual(["grain-sand/0", "grain-sand/1", "grain-sand/2", "grain-sand/3"]);
      const order = ['data-gradient="brushed-lines"', 'data-surface="grain-sand" data-layer="0"', 'data-layer="3"', 'data-effect="first-snow"'].map((s) => html.lastIndexOf(s));
      expect(order).toEqual([...order].sort((a, b) => a - b));
      expect(order[0]).toBeGreaterThan(0);
    });

    it("paints a container, which then hosts the layers", () => {
      const html = render({ type: "Container", props: { id: "x", surface: "grain-card" } });
      expect(html).toMatch(/class="qb-box"[^>]*data-surface-host=""[^>]*><div class="qb-surface-layer" data-surface="grain-card"/);
      expect(render({ type: "Container", props: { id: "x" } })).not.toMatch(/class="qb-box"[^>]*data-surface-host/);
    });

    it("paints the canvas of the page and pins viewport layers", () => {
      const pinned = { ...hmFroidTheme.surfaces.presets.find((s) => s.id === "spotlight")!, id: "pinned" };
      pinned.layers = pinned.layers.map((l) => ({ ...l, attach: "viewport" as const }));
      const theme = { ...hmFroidTheme, surfaces: { ...hmFroidTheme.surfaces, presets: [pinned] }, frame: { ...hmFroidTheme.frame, canvasSurface: "pinned" } };
      const html = renderToString(<ThemeRoot theme={theme}>x</ThemeRoot>);
      expect(html).toMatch(/^<div[^>]*data-surface-host=""/);
      expect(html).toContain('data-surface="pinned" data-layer="0" data-attach="viewport"');
      expect(renderToString(<ThemeRoot theme={hmFroidTheme}>x</ThemeRoot>)).not.toMatch(/data-surface-host=""|class="qb-surface-layer"/);
    });

    it("renders nothing for a preset the theme no longer has", () => {
      expect(layers(render({ type: "Hero", props: { id: "x", section: { background: { surface: "gone" } } } }))).toEqual([]);
    });
  });

  it("renders sparse props from Puck without crashing", () => {
    const sparse = doc({ type: "Heading", props: { id: "h", text: "Hi" } }, { type: "Section", props: { id: "s" } });
    expect(() => renderToString(<QuboRender registry={registry} data={sparse} metadata={{ theme: hmFroidTheme }} />)).not.toThrow();
  });

  it("renders blueprints with schema placeholders", () => {
    const bp = blueprintNode(registry, instantiate(registry, "Faq"));
    const html = renderToString(<QuboRender registry={registry} data={doc(bp)} metadata={{ theme: hmFroidTheme, blueprint: true }} />);
    expect(html).toContain("{{section.header.title}}");
    expect(html).toContain("{{section.items[0].question}}");
    const hero = blueprintNode(registry, instantiate(registry, "Hero"));
    const heroHtml = renderToString(<QuboRender registry={registry} data={doc(hero)} metadata={{ theme: hmFroidTheme }} />);
    expect(heroHtml).toContain("{{section.content[1].text}}");
  });
});

describe("fixtures", () => {
  it("HM Froid home validates and renders with bound product data", () => {
    const data = hmFroidHomeFixture();
    expect(validateDocument(data, registry)).toEqual([]);
    const grid = data.content.find((n) => n.type === "ProductGrid")!;
    const html = renderToString(
      <QuboRender
        registry={registry}
        data={data}
        metadata={{ theme: hmFroidTheme, locale: "fr", data: { [grid.props.id as string]: sampleProducts } }}
      />,
    );
    expect(html).toContain("Chambre froide positive");
    expect(html).toContain('href="/products/vitrine-150"');
    expect(html).toMatch(/<span class="qb-decor" data-decor="squiggle" data-decor-kind="squiggle" data-decor-animate="true">froid professionnel<svg class="qb-decor-mark"[^>]*><path d="M1 4[^"]*"><\/path><\/svg><\/span>/);
    expect(html).toContain('href="tel:+3220000000"');
  });

  it("list items from partial input are filled", () => {
    const grid = instantiate(registry, "FeatureGrid", { props: { items: [{ title: "Only title" }] } });
    const item = (grid.props as Record<string, any>).items[0];
    expect(item.link).toEqual({ kind: "url", value: "" });
    expect(item.icon).toBe("check");
  });
});

describe("sample media", () => {
  it("fills empty images through slots and leaves section chrome and set media alone", () => {
    const split = withSampleMedia(instantiate(registry, "SplitMedia"));
    const props = split.props as Record<string, any>;
    expect(sampleImages).toContain(props.media?.url);
    expect(props.section?.background?.media?.url).toBeFalsy();
    const set = instantiate(registry, "SplitMedia", { props: { media: { url: "https://x.test/a.jpg", alt: "a" } } });
    expect((withSampleMedia(set).props as Record<string, any>).media.url).toBe("https://x.test/a.jpg");
    for (const def of registry.list()) {
      const node = withSampleMedia(instantiate(registry, def.name));
      expect(validateDocument({ root: { props: {} }, content: [node] }, registry)).toEqual([]);
    }
  });
});

describe("puck & AI contracts", () => {
  it("editor config exposes fields, categories and theme-driven options", () => {
    const config = createEditorConfig(registry, { fieldContext: { theme: hmFroidTheme, audience: "merchant" } });
    expect(Object.keys(config.components)).toHaveLength(library.length);
    const hero = config.components.Hero as any;
    expect(hero.fields.content.type).toBe("slot");
    expect(hero.fields.section.type).toBe("object");
    // builder-only art is hidden for merchants
    expect(hero.fields.section.objectFields.art).toBeUndefined();
    const schemeOptions = hero.fields.section.objectFields.scheme.options.map((o: any) => o.value);
    expect(schemeOptions).toEqual(expect.arrayContaining(["", "paper", "plate", "graphite"]));
    expect(config.categories?.sections?.components).toContain("Hero");
  });

  it("render config keeps only structural (slot) fields", () => {
    const config = toPuckConfig(registry, { mode: "render" });
    const hero = config.components.Hero as any;
    expect(Object.keys(hero.fields)).toEqual(["content"]);
  });

  it("JSON schema and catalog serialise", () => {
    const schema = toJsonSchema(registry, { capabilities: [] });
    const json = JSON.stringify(schema);
    expect(json).toContain('"const":"Hero"');
    expect(json).not.toContain('"const":"ProductGrid"');
    expect(blockCatalog(registry).find((b) => b.name === "Hero")?.presets.length).toBeGreaterThan(0);
  });

  it("embeds are allow-listed", () => {
    expect(embedOf("https://www.youtube.com/watch?v=abc")?.src).toBe("https://www.youtube-nocookie.com/embed/abc");
    expect(embedOf("https://youtu.be/abc")?.src).toBe("https://www.youtube-nocookie.com/embed/abc");
    expect(embedOf("https://evil.example.com/x")).toBeNull();
    expect(embedOf("http://www.youtube.com/watch?v=abc")).toBeNull();
    expect(embedOf("javascript:alert(1)")).toBeNull();
  });
});

describe("blog blocks", () => {
  const render = (node: SlotNode, metadata: RenderMetadata = {}) => renderToString(<QuboRender registry={registry} data={doc(node)} metadata={{ theme: hmFroidTheme, ...metadata }} />);
  const post = { title: "Mon article", date: "1 mai 2026", dateTime: "2026-05-01T08:00:00.000Z", minutes: 4, category: "Conseils", gallery: [] };

  it("shows the post, a sample in the editor, and nothing on a page without one", () => {
    const node = instantiate(registry, "ArticleHeader");
    const live = render(node, { locale: "fr", data: { article: post } });
    expect(live).toMatch(/<h1[^>]*>Mon article<\/h1>/);
    expect(live).toContain("4 min de lecture");
    expect(live).toContain('dateTime="2026-05-01T08:00:00.000Z"');
    expect(render(node, { blueprint: true })).toContain("The title of the post");
    expect(render(node)).not.toContain("<h1");
  });

  it("falls back to the stacked layout when a post has no cover", () => {
    const node = instantiate(registry, "ArticleHeader", { props: { layout: "overlay" } });
    expect(render(node, { data: { article: post } })).toContain('data-layout="stacked"');
    expect(render(node, { data: { article: { ...post, cover: { src: "https://cdn.test/a.webp", alt: "Cover" } } } })).toContain('data-layout="overlay"');
  });

  it("turns page and product links of a post into paths of the language being rendered", () => {
    const html = '<p><a href="page:contact#form">a</a> <a target="_blank" href="product:frigo-600">b</a> <a href="https://example.test/page:x">c</a> href="page:text"</p>';
    expect(resolveBodyLinks(html, { basePath: "/nl", links: { "page:contact": "/nl/contacteer-ons" } })).toBe(
      '<p><a href="/nl/contacteer-ons#form">a</a> <a target="_blank" href="/nl/products/frigo-600">b</a> <a href="https://example.test/page:x">c</a> href="page:text"</p>',
    );
  });

  it("paginates the blog page with /page/N and keeps the first page's own address", () => {
    const node = instantiate(registry, "PostList", { props: { limit: 1 } });
    const items = [{ title: "Post", href: "/blog/post" }];
    const html = render(node, { data: { [node.props.id as string]: { items, page: { number: 2, size: 1, total: 3, path: "/blog", segment: "page" } } } });
    expect(html).toContain('href="/blog" rel="prev"');
    expect(html).toContain('href="/blog/page/3" rel="next"');
    expect(render(node, { data: { [node.props.id as string]: items } })).not.toContain("qb-pagination\"");
  });

  describe("post list", () => {
    const items = [{ title: "A", href: "/a", category: "Tips", date: "1 mei", minutes: 3 }, { title: "B", href: "/b", tags: ["Spotlight"] }, { title: "C", href: "/c" }];
    const filter = (active?: string) => ({ all: "/blog#post-filter", items: ["Tips", "Nieuws"].map((name) => ({ name, href: `/blog?category=${name}`, active: name === active })) });
    const list = (props: Record<string, unknown>, data: object = { items }) => {
      const node = instantiate(registry, "PostList", { props });
      return render(node, { locale: "nl-BE", data: { [node.props.id as string]: data } });
    };
    const badged = (html: string) => html.split("<article").slice(1).flatMap((card) => (card.includes('data-tone="primary"') ? [/<h3[^>]*>(.)/.exec(card)![1]] : []));

    it("keeps the chosen category on every page of the list", () => {
      const html = list({ limit: 1 }, { items, filter: filter("Tips"), page: { number: 2, size: 1, total: 3, path: "/blog", segment: "page", params: { category: "tips & co" } } });
      expect(html).toContain('href="/blog?category=tips+%26+co" rel="prev"');
      expect(html).toContain('href="/blog/page/3?category=tips+%26+co" rel="next"');
      expect(html).toMatch(/<a href="\/blog\?category=Tips" aria-current="true">/);
    });

    it("badges the newest post until a category is chosen, and a tagged post always", () => {
      expect(badged(list({}))).toEqual([]);
      expect(badged(list({ featured: { badge: "newest", tag: "", label: "" } }))).toEqual(["A"]);
      expect(badged(list({ featured: { badge: "newest", tag: "", label: "" } }, { items, filter: filter("Tips") }))).toEqual([]);
      const tagged = { featured: { badge: "tag", tag: "spotlight", label: "" }, layout: "featured-first" };
      expect(badged(list(tagged, { items, filter: filter("Tips") }))).toEqual(["B"]);
      expect(list(tagged)).toMatch(/qb-posts-featured".*?<h3[^>]*>B.*?qb-grid.*?>A<.*?>C</);
      expect(list(tagged)).toContain("Uitgelicht");
      expect(badged(list({ featured: { badge: "tag", tag: "", label: "" } }))).toEqual([]);
    });

    it("writes category, date and reading time on one line, or the category apart with icons", () => {
      const shown = { showCategory: true, showReadingTime: true };
      expect(list(shown).replace(/<!-- -->/g, "")).toContain('<p class="qb-muted qb-small">Tips · 1 mei · 3 min leestijd</p>');
      const split = list({ ...shown, meta: "split", showIcons: true });
      expect(split).toMatch(/data-tone="neutral">Tips</);
      expect(split).toMatch(/data-icons="true"><span><svg.*?<\/svg>1 mei<\/span>/);
    });
  });

  it("puts a link above the title of a post, and can leave the title to the cover", () => {
    const show = (props: Record<string, unknown>, cover = true) => render(instantiate(registry, "ArticleHeader", { props }), { data: { article: { ...post, ...(cover ? { cover: { src: "https://cdn.test/a.webp", alt: "" } } : {}) } } });
    expect(show({})).not.toContain('class="qb-back-link"');
    expect(show({ backLink: { label: "Terug", link: { kind: "page", value: "blog" } } })).toMatch(/class="qb-back-link" href="\/blog">.*?Terug.*?<h1/);
    expect(show({ media: "none" })).not.toMatch(/<[^>]*class="[^"]*qb-article-cover/);
    expect(show({ media: "cover-only" })).toMatch(/<h1 class="qb-sr-only">Mon article<\/h1>.*qb-article-cover/);
    expect(show({ media: "cover-only" }, false)).toMatch(/<h1 class="qb-heading/);
    const stored = migrateDocument(doc({ type: "ArticleHeader", props: { id: "h", showCover: false } }), registry);
    expect(stored.data.content[0]!.props).toMatchObject({ media: "none" });
  });

  it("puts the newest post apart on the first page only", () => {
    const node = instantiate(registry, "PostList", { props: { layout: "featured-first" } });
    const page = (number: number) => ({ items: [{ title: "A", href: "/a" }, { title: "B", href: "/b" }], page: { number, size: 3, total: 6, path: "/blog", segment: "page" } });
    const featured = '<div class="qb-posts qb-posts-featured"';
    expect(render(node, { data: { [node.props.id as string]: page(1) } })).toContain(featured);
    expect(render(node, { data: { [node.props.id as string]: page(2) } })).not.toContain(featured);
  });
});

describe("site type presets", () => {
  it("every template starter validates for every site type", async () => {
    const { siteTypePresets, templateStarter } = await import("../presets");
    for (const preset of Object.values(siteTypePresets)) {
      for (const t of preset.templates) {
        const doc = templateStarter(t.kind, registry);
        expect(validateDocument(doc, registry), `${preset.type}/${t.kind}`).toEqual([]);
        expect(() => renderToString(<QuboRender registry={registry} data={doc} metadata={{ theme: hmFroidTheme }} />)).not.toThrow();
      }
      expect(preset.templates.filter((t) => t.isSystem).map((t) => t.kind)).toEqual(["not_found", "password", "maintenance"]);
    }
  });
});

describe("decor", () => {
  const heading = registry.get("Heading")!;
  const html = (props: Record<string, unknown>) =>
    renderToString(heading.component({ ...heading.defaults, ...props, puck: { metadata: { theme: hmFroidTheme } } }) as never);

  it("prefers ranges picked on this exact text and merges overlaps", () => {
    const text = "the cold or the cold";
    const ranges = [{ hash: hashText(text), at: [[16, 20], [4, 8], [6, 9]] as [number, number][] }];
    expect(decorRanges(text, { preset: "box", match: "the", ranges })).toEqual([[4, 9], [16, 20]]);
  });

  it("falls back to the phrase when the text changed since the ranges were picked", () => {
    const value = { preset: "box", match: "cold", ranges: [{ hash: hashText("old text"), at: [[0, 3]] as [number, number][] }] };
    expect(decorRanges("Stay COLD", value)).toEqual([[5, 9]]);
    expect(decorRanges("Stay warm", value)).toEqual([]);
  });

  it("tells the AI where preset ids come from", () => {
    const json = JSON.stringify(toJsonSchema(registry));
    expect(json).toContain("Id from the theme's surfaces.gradients");
    expect(json).toContain("Id from the theme's effects.presets");
  });

  it("renders nothing extra for unknown presets", () => {
    expect(html({ text: "Le froid", decor: { preset: "nope", match: "froid", ranges: [] } })).not.toContain("qb-decor");
  });

  it("upgrades v1 highlight to the accent decor, on load and at render", () => {
    const v1 = { id: "Heading-1", text: "Le froid professionnel", highlight: "froid", level: "h2", _v: 1 };
    const { data } = migrateDocument({ root: { props: {} }, content: [{ type: "Heading", props: v1 }] }, registry);
    const props = data.content[0]!.props as Record<string, unknown>;
    expect(props._v).toBe(registry.get("Heading")!.version);
    expect(props.highlight).toBeUndefined();
    expect(props.decor).toEqual({ preset: "accent", match: "froid", ranges: [] });
    expect(renderToString(heading.component({ ...v1, puck: { metadata: { theme: hmFroidTheme } } }) as never)).toContain(
      'data-decor="accent" data-decor-kind="color">froid</span>',
    );
  });
});


describe("SiteHeader navigation patterns", () => {
  const header = registry.get("SiteHeader")!;
  const html = (props: Record<string, unknown>, theme = hmFroidTheme) =>
    renderToString(header.component({ ...header.defaults, id: "SiteHeader-t", ...props, puck: { metadata: { theme } } }) as never);
  const links = [{ label: "Shop", link: { kind: "url", value: "/shop" }, image: null, children: [{ label: "Ovens", link: { kind: "url", value: "/ovens" }, description: "Combi and pizza" }] }];

  it("a header with its own collapse width prints the rules for that width only", () => {
    const at = (props: Record<string, unknown>) =>
      renderToString(header.component({ ...header.defaults, id: "SiteHeader-c", ...props, puck: { metadata: {} } }) as never);
    expect(at({})).not.toMatch(/data-collapse-at|<style/);
    const md = at({ collapseAt: "md" });
    expect(md).toContain('data-collapse-at="md"');
    expect(md).toMatch(/max-width: 767px[^@]*\.qb-site-nav { display: none/);
    expect(md).not.toContain("--qb-rail");
    expect(at({ collapseAt: "lg", pattern: "sidebar" })).toMatch(/min-width: 1024px\) {\s*\[data-theme\]:has/);
    expect(at({ collapseAt: "md", pattern: "sheet" })).not.toContain("data-collapse-at");
  });

  it("renders the menu as a native popover with the theme's nav motion", () => {
    const theme = { ...hmFroidTheme, motion: { ...hmFroidTheme.motion, nav: { enter: "circle", exit: "fade", durationIn: 500, durationOut: 200 } } } as typeof hmFroidTheme;
    const out = html({ pattern: "fullscreen", links }, theme);
    expect(out).toContain('popover="auto"');
    expect(out).toMatch(/popovertarget="qb-menu-SiteHeader-t"/i);
    expect(out).toMatch(/data-menu="fullscreen"[^>]*data-enter="circle"[^>]*data-exit="fade"/);
    expect(out).toContain('data-collapse="always"');
    expect(out).not.toContain('class="qb-site-nav"');
  });

  it("keeps inline links for bar layouts and uses the small-screen menu kind", () => {
    const out = html({ pattern: "bar", menu: "sheet", side: "left", links });
    expect(out).toContain('class="qb-site-nav"');
    expect(out).toMatch(/data-menu="sheet" data-side="left"/);
    expect(html({ pattern: "bar", menu: "drop", links })).toMatch(/data-menu="drop" data-side="top"/);
  });

  it("renders mega panels with descriptions", () => {
    const out = html({ pattern: "bar-mega", links });
    expect(out).toContain("qb-site-mega");
    expect(out).toContain("Combi and pizza");
  });

  it("sizes and places the logo, links and buttons only when asked", () => {
    const cta = { ctaLabel: "Book", ctaLink: { kind: "url", value: "/book" }, ctaIcon: "calendar-check" };
    const plain = html({ links, ...cta });
    expect(plain).not.toMatch(/data-(logo|bar-height|sides|links-shift|corners|align|sized|weight|gap|look|icon-sized)/);
    expect(plain.match(/qb-site-cta/g)).toHaveLength(2);

    const out = html({
      links, ...cta,
      logoHeight: { base: 30.5, md: 22 }, logoShift: { base: { x: 3, y: -2 } }, barHeight: { base: 44 }, sideSpacing: { base: "md", lg: "sm" }, corners: "md",
      linksAlign: "center", linksShift: { base: 0, xl: 60 }, linkWeight: "400", linkSize: { base: "inherit", lg: "-1" },
      linkSpacing: { base: null, lg: { step: "2xl" }, xl: { px: 104 }, "2xl": { px: 152 } },
      ctaSize: "md", ctaIconSize: { base: "lg", md: "md" }, ctaInMenu: false, menuButton: "outline", actionsSpacing: "2xs",
    });
    for (const [name, value] of Object.entries({
      "logo-h": "30.5px", "logo-h-md": "22px", "logo-y": "-2px", "bar-h": "44px", "bar-px-lg": "var(--qb-gap-sm)", "nav-x-xl": "60px", "nav-weight": "400", "nav-size-lg": "var(--qb-step-n1)",
      "nav-gap": "var(--qb-gap-md)", "nav-gap-lg": "var(--qb-gap-2xl)", "nav-gap-xl": "104px", "nav-gap-2xl": "152px", "cta-icon-md": "20px", "actions-gap": "var(--qb-gap-2xs)",
    })) expect(out).toContain(`--qb-${name}:${value}`);
    expect(out).toContain('data-corners="md"');
    expect(out).toContain('data-align="center"');
    expect(out).toMatch(/qb-site-menu-toggle" data-look="outline"/);
    expect(out.match(/qb-site-cta/g)).toHaveLength(1);
  });

  it("centres the links in the bar whatever the logo and the button measure, and keeps a stacked header as it is", () => {
    expect(html({ links })).not.toContain("data-links-center");
    expect(html({ links, linksAlign: "center" })).not.toContain("data-links-center");
    expect(html({ links, linksAlign: "center-bar" })).toContain('data-links-center="true"');
    expect(html({ links, linksAlign: "center-bar", stacked: true })).not.toContain("data-links-center");
  });

  it("offers the light/dark switch only on dual themes", () => {
    expect(html({ modeSwitch: true }, woosterTheme)).toContain("data-qb-mode-toggle");
    expect(html({ modeSwitch: true })).not.toContain("data-qb-mode-toggle");
    expect(html({}, woosterTheme)).not.toContain("data-qb-mode-toggle");
  });

  it("fills the layout defaults for headers saved before patterns existed", () => {
    const { pattern: _p, menu: _m, side: _s, ...old } = header.defaults as Record<string, unknown>;
    const out = renderToString(header.component({ ...old, id: "SiteHeader-o", links, puck: { metadata: {} } }) as never);
    expect(out).toContain('data-pattern="bar"');
    expect(out).toMatch(/data-menu="drop"/);
  });

  const at = (props: Record<string, unknown>, metadata: Record<string, unknown>) =>
    renderToString(header.component({ ...header.defaults, id: "SiteHeader-t", ...props, puck: { metadata: { theme: hmFroidTheme, ...metadata } } }) as never);
  const link = (label: string, value: string, more: Record<string, unknown> = {}) => ({ label, link: { kind: "url", value }, image: null, children: [], showOn: "all", breakBefore: false, ...more });
  const bar = (out: string) => out.slice(out.indexOf('class="qb-site-nav"'), out.indexOf("qb-site-actions"));
  const menu = (out: string) => out.slice(out.indexOf('class="qb-site-menu-panel"'));

  it("turns a stored sticky switch into a position", () => {
    const { position: _p, ...rest } = header.defaults as Record<string, unknown>;
    const stored = (sticky: boolean) => renderToString(header.component({ ...rest, sticky, _v: 2, id: "SiteHeader-o", puck: { metadata: {} } }) as never);
    expect(stored(true)).toContain('data-sticky="true"');
    expect(stored(false)).not.toContain("data-sticky");
    expect(html({ position: "overlay" })).toContain('data-overlay="true"');
  });

  it("shows links in the bar, in the menu, or in both", () => {
    const out = html({ links: [link("Both", "/a"), link("Wide", "/b", { showOn: "bar" }), link("Small", "/c", { showOn: "menu", breakBefore: true })] });
    expect([bar(out).includes("Wide"), bar(out).includes("Small"), menu(out).includes("Wide"), menu(out).includes("Small")]).toEqual([true, false, false, true]);
    expect(menu(out).match(/data-break/g)).toHaveLength(1);
    // The first link of the menu has nothing above it to separate from.
    expect(html({ links: [link("Wide", "/b", { showOn: "bar" }), link("Small", "/c", { breakBefore: true })] })).not.toContain("data-break");
  });

  it("marks the current page and the section it belongs to", () => {
    const links = [link("Home", "/"), link("Blog", "/blog"), link("Block", "/blo"), link("Part", "/blog#top")];
    const marks = (path: string, extra: Record<string, unknown> = {}) => (bar(at({ links }, { path, ...extra })).match(/aria-current="\w+"[^>]*>[^]*?<\/a>/g) ?? []).map((m) => m.replace(/<[^>]+>/g, "").replace(/[^>]*aria-current="(\w+)"[^>]*>/, "$1:").trim());
    expect(marks("/blog/")).toEqual(["page:Blog"]);
    expect(marks("/blog/my-post")).toEqual(["true:Blog"]);
    expect(marks("/")).toEqual(["page:Home"]);
    expect(marks("/other")).toEqual([]);
  });

  it("drops the button on the page it opens, and only there", () => {
    const cta = { ctaLabel: "Book now", ctaLink: { kind: "url", value: "/book" }, ctaHideOnTarget: true, ctaIcon: "calendar-check", ctaMobile: "icon" };
    expect(at(cta, { path: "/book" })).not.toContain("Book now");
    expect(at(cta, { path: "/book/done" })).toContain("Book now");
    expect(at({ ...cta, ctaHideOnTarget: false }, { path: "/book" })).toMatch(/data-phone="icon"/);
    expect(at({ ...cta, ctaIcon: "" }, { path: "/" })).toMatch(/data-phone="full"/);
  });

  it("lets a page choose the header's text colour", () => {
    expect(at({ tone: "light" }, {})).toContain('data-tone="light"');
    expect(at({ tone: "light" }, { headerTone: "dark" })).toContain('data-tone="dark"');
    expect(at({ tone: "light" }, { headerTone: "dark" })).toContain('data-page-tone="dark"');
    expect(at({ tone: "dark" }, {})).not.toContain("data-page-tone");
    expect(at({}, {})).not.toContain("data-tone");
  });

  it("keeps the menu out of the top layer in the editor, where it would cover the selection frame", () => {
    const { component, defaults } = header;
    const out = renderToString(component({ ...defaults, id: "SiteHeader-t", puck: { isEditing: true, metadata: { theme: hmFroidTheme } } }) as never);
    expect(out).toContain('class="qb-site-menu-panel"');
    expect(out).not.toContain("popover=");
  });

  it("styles the side sheet only, and keeps px and rem sheets narrower than the screen", () => {
    const sheet = { ...(header.defaults as unknown as { sheet: object }).sheet, width: { base: { v: 75, u: "vw" }, md: { v: 480, u: "px" } }, radius: { px: 32 }, blur: 12, itemEntrance: "stagger" };
    const out = html({ menu: "sheet", sheet });
    expect(out).toContain("--qb-sheet-w:75vw");
    expect(out).toContain("--qb-sheet-w-md:min(480px, 88vw)");
    expect(out).toMatch(/data-ground="glass" data-stagger="true"/);
    expect(html({ menu: "drop", sheet })).not.toMatch(/data-ground|data-stagger|--qb-sheet/);
  });
});

describe("media modifiers", () => {
  const render = (name: string, props: Record<string, unknown>, metadata: Record<string, unknown> = {}, isEditing = false) => {
    const def = registry.get(name)!;
    const slots = Object.fromEntries(Object.entries(def.fields).flatMap(([k, d]) => (d.kind === "slot" ? [[k, () => null]] : [])));
    return renderToString(def.component({ ...def.defaults, ...slots, id: `${name}-t`, ...props, puck: { isEditing, metadata: { theme: hmFroidTheme, ...metadata } } }) as never);
  };
  const image = { url: "https://example.com/a.jpg", alt: "Oven" };

  it("wraps images in a frame carrying shape, parallax and reveal", () => {
    const out = render("Image", { image, mask: "arch", parallax: "subtle", reveal: "rise", hover: "zoom", radius: { step: "md" } });
    expect(out).toMatch(/class="qb-figure" data-reveal="rise" data-hover="zoom"/);
    expect(out).toMatch(/class="qb-media-frame qb-frame" data-mask="arch" data-parallax="subtle"/);
    expect(out).toContain("--qb-frame-radius:var(--qb-radius-md)");
    expect(out).toContain('class="qb-image"');
  });

  it("keeps an image or logo moving for visitors, never in the editor or on a still theme", () => {
    for (const name of ["Image", "Logo"]) {
      expect(render(name, { image, ambient: "pulse" })).toContain('data-ambient="pulse"');
      expect(render(name, { image })).not.toContain("data-ambient");
      expect(render(name, { image, ambient: "float" }, {}, true)).not.toContain("data-ambient");
      expect(render(name, { image, ambient: "float" }, { theme: { ...hmFroidTheme, motion: { ...hmFroidTheme.motion, profile: "none" } } })).not.toContain("data-ambient");
    }
  });

  it("gives circle shapes a square ratio unless one is chosen", () => {
    expect(render("Image", { image, mask: "circle" })).toContain("aspect-ratio:1/1");
    expect(render("Image", { image, mask: "circle", aspect: "4/5" })).toContain("aspect-ratio:4/5");
    expect(render("Image", { image })).not.toContain("data-ratio");
  });

  it("only applies a custom shape when a mask image is chosen", () => {
    expect(render("Image", { image, mask: "custom" })).not.toContain("data-mask");
    const out = render("Image", { image, mask: "custom", maskImage: { url: "https://example.com/m.svg", alt: "" } });
    expect(out).toContain('data-mask="custom"');
    expect(out).toContain("--qb-mask-image:url(&quot;https://example.com/m.svg&quot;)");
  });

  it("renders overlay captions inside the frame", () => {
    const out = render("Image", { image, caption: "Fresh", captionPosition: "overlay" });
    expect(out).toMatch(/qb-media-frame[^]*qb-figure-overlay[^>]*>Fresh/);
    expect(render("Image", { image, caption: "Fresh" })).toContain('<figcaption class="qb-muted">Fresh');
  });

  it("pins annotations on the frame with a legend for narrow containers, and plates captions", () => {
    const annotations = [
      { label: "Rails 600 x 400", x: 30, y: 40, side: "auto" },
      { label: "Badge", x: 80, y: 10, side: "auto" },
    ];
    const out = render("Image", { image, annotations });
    expect(out).toContain("data-annotated");
    expect(out).toMatch(/qb-media-frame[^]*<ol class="qb-annotations"[^]*data-side="right" style="--qb-pin-x:30%[^]*data-side="left"/);
    expect(out).toMatch(/<ol class="qb-annotation-legend"[^]*Rails 600 x 400[^]*Badge/);
    expect(render("Image", { image })).not.toContain("qb-annotations");
    expect(render("Image", { image, caption: "Ambiance", captionPosition: "overlay", captionStyle: "plate" })).toMatch(/qb-figure-overlay[^>]*data-style="plate"/);
  });

  it("blends a packshot's white away only when asked", () => {
    expect(render("Image", { image, fit: "contain", blend: "multiply" })).toMatch(/<img class="qb-image"[^>]*data-blend="multiply"/);
    expect(render("Image", { image })).not.toContain("data-blend");
  });

  it("marks an image for tap-to-enlarge only when it does not link elsewhere", () => {
    expect(render("Image", { image, zoom: true })).toMatch(/<img class="qb-image"[^>]*data-zoom="true"/);
    expect(render("Image", { image, zoom: true, link: { kind: "url", value: "https://example.com" } })).not.toContain("data-zoom");
    expect(render("Image", { image })).not.toContain("data-zoom");
  });

  it("renders brand glyphs through a theme variable and keeps built-in icons", () => {
    const glyph = renderToString(<IconGlyph name="glyph:tray" size={32} />);
    expect(glyph).toContain('class="qb-glyph"');
    expect(glyph).toContain("--qb-glyph:var(--qb-glyph-tray)");
    expect(glyph).toContain("--qb-glyph-size:32px");
    expect(renderToString(<IconGlyph name='glyph:x");}<' />)).toContain("var(--qb-glyph-x)");
    expect(renderToString(<IconGlyph name="snowflake" />)).toContain("<svg");
  });

  it("renders spec rows and skips rows without a label", () => {
    const out = render("Specs", { title: "Baker 800", rows: [{ label: "Volume", value: "612 L" }, { label: "", value: "x" }, { label: "Temp", value: "" }], note: "Source: fiche", values: "mono" });
    expect(out).toMatch(/class="qb-specs" data-values="mono"/);
    expect(out).toMatch(/<dt>Volume<\/dt><dd>612 L<\/dd>/);
    expect(out).toMatch(/<dt>Temp<\/dt><dd>–<\/dd>/);
    expect(out.match(/<dt>/g)).toHaveLength(2);
    expect(out).toContain("Source: fiche");
  });

  it("marks ambient videos for the runtime and shares the frame", () => {
    const out = render("Video", { video: { url: "https://example.com/v.mp4", alt: "" }, mask: "squircle", reveal: "fade" });
    expect(out).toContain("data-ambient");
    expect(out).toMatch(/data-reveal="fade"[^]*data-mask="squircle"/);
    expect(render("Video", { video: { url: "https://example.com/v.mp4", alt: "" }, mode: "player" })).not.toContain("data-ambient");
  });

  it("offers WebM before MP4 and the phone files before both", () => {
    const file = (name: string) => ({ url: `https://example.com/${name}`, alt: "" });
    const sources = (out: string) => [...out.matchAll(/<source src="[^"]*\/([^"/]+)"([^>]*)>/g)].map((m) => [m[1], /type="([^"]+)"/.exec(m[2]!)?.[1], m[2]!.includes("media=")]);
    const all = { video: file("wide.mp4"), videoAlt: file("wide.webm"), mobileVideo: file("tall.mp4"), mobileVideoAlt: file("tall.webm") };
    expect(sources(render("Video", all))).toEqual([
      ["tall.webm", "video/webm", true],
      ["tall.mp4", "video/mp4", true],
      ["wide.webm", "video/webm", false],
      ["wide.mp4", "video/mp4", false],
    ]);
    // Chrome refuses the QuickTime type but plays most MOV files, so those carry no type.
    expect(sources(render("Video", { video: file("wide.mov") }))).toEqual([["wide.mov", undefined, false]]);
    expect(sources(render("Video", { videoAlt: file("only.webm") }))).toEqual([["only.webm", "video/webm", false]]);
  });

  it("starts a player on its own only when it is muted", () => {
    const player = (props: Record<string, unknown>) => /<video[^>]*>/.exec(render("Video", { video: { url: "https://example.com/v.mp4", alt: "" }, mode: "player", ...props }))![0];
    expect(player({})).toMatch(/controls=""/);
    expect(player({})).not.toMatch(/autoplay|muted|loop/i);
    expect(player({ autoplay: true, loop: true })).toMatch(/(?=.*autoplay)(?=.*muted)(?=.*loop)/i);
    expect(player({ controls: "none" })).toMatch(/(?=.*autoplay)(?=.*muted)/i);
    expect(player({ controls: "none" })).not.toContain("controls=");
    expect(player({ controls: "minimal" })).not.toMatch(/controls=|autoplay|muted/i);
  });

  it("labels the minimal controls in the language of the page", () => {
    const out = render("Video", { video: { url: "https://example.com/v.mp4", alt: "" }, mode: "player", controls: "minimal" }, { locale: "nl-BE" });
    expect(out).toMatch(/aria-label="Afspelen"[^>]*data-play="Afspelen" data-pause="Pauzeren"/);
    expect(out).toContain('aria-label="Geluid uit"');
    expect(render("Video", { video: { url: "https://example.com/v.mp4", alt: "" }, controls: "minimal" })).not.toContain("qb-video-ui");
  });

  it("keeps the linked card lift by default and offers other hovers", () => {
    expect(render("Card", { image, content: () => null, link: { kind: "url", value: "/x" } })).toMatch(/data-linked="true" data-hover="lift"/);
    const out = render("Card", { image, content: () => null, hover: "zoom" });
    expect(out).toContain('data-hover="zoom"');
    expect(out).toContain('class="qb-card-figure"');
  });
});

describe("page settings", () => {
  const [a, b] = hmFroidTheme.motion.transitions;
  const snow = hmFroidTheme.effects.presets[0]!;
  const theme = {
    ...hmFroidTheme,
    motion: { ...hmFroidTheme.motion, transition: "native" },
    effects: { ...hmFroidTheme.effects, active: snow.id, schedule: { enabled: true, from: "12-01", to: "01-06" } },
  };
  const html = (page: PageSettings) => renderToString(<ThemeRoot theme={theme} page={page}>x</ThemeRoot>);

  it("renders the theme effect with its schedule, a page pick without, or nothing", () => {
    expect(html({})).toContain('data-effect-schedule="12-01..01-06"');
    expect(html({ effect: "none" })).not.toContain("<div class=\"qb-effect\"");
    const own = html({ effect: hmFroidTheme.effects.presets[1]!.id });
    expect(own).toContain(`data-effect="${hmFroidTheme.effects.presets[1]!.id}"`);
    expect(own).not.toContain("data-effect-schedule=\"");
  });

  it("renders the intro only on storefront pages of a theme that enables it", () => {
    const intro = { ...theme, motion: { ...theme.motion, intro: { ...theme.motion.intro, enabled: true, exit: "doors" as const, seam: true } } };
    const with_ = renderToString(<ThemeRoot theme={intro} intro>x</ThemeRoot>);
    expect(with_).toMatch(/<script>[^<]*qb-intro[^<]*<\/script><div class="qb-intro-screen"[^>]*data-exit="doors"/);
    expect(with_).toContain("qb-intro-seam");
    expect(renderToString(<ThemeRoot theme={intro}>x</ThemeRoot>)).not.toContain('class="qb-intro-screen"');
    expect(renderToString(<ThemeRoot theme={theme} intro>x</ThemeRoot>)).not.toContain('class="qb-intro-screen"');
  });

  it("skips the load intro after an in-site link but replays it on reload, and swaps the logo per mode", () => {
    const run = (type: string, referrer: string) => {
      const attrs: Record<string, string> = {};
      const g = {
        document: { documentElement: { setAttribute: (k: string) => (attrs[k] = "") }, referrer },
        performance: { getEntriesByType: () => [{ type }] },
        location: { origin: "https://w.test" },
        sessionStorage: { getItem: () => null, setItem: () => undefined },
        setTimeout: () => 0,
        URL,
      };
      new Function(...Object.keys(g), introScript("load", 1000))(...Object.values(g));
      return "data-qb-intro-seen" in attrs;
    };
    expect(run("navigate", "https://w.test/")).toBe(true);
    expect(run("back_forward", "")).toBe(true);
    expect(run("reload", "https://w.test/a")).toBe(false);
    expect(run("navigate", "https://google.com/")).toBe(false);
    expect(run("navigate", "")).toBe(false);
    const theme = { ...woosterTheme, brand: { ...woosterTheme.brand, logo: { url: "/l.svg" }, logoInverse: { url: "/d.svg" } } } as typeof woosterTheme;
    const out = renderToString(<ThemeRoot theme={theme} intro>x</ThemeRoot>);
    expect(out).toMatch(/src="\/l.svg"[^>]*data-on="light"/);
    expect(out).toMatch(/src="\/d.svg"[^>]*data-on="dark"/);
  });

  describe("staged intro", () => {
    const url = (value: string) => ({ kind: "url" as const, value });
    const staged = (v: object = {}) => ({
      ...theme,
      motion: {
        ...theme.motion,
        intro: IntroSchema.parse({
          enabled: true, exit: "doors", endOn: ["interaction", "media-end"], contentEnter: "rise", pages: "home",
          media: { video: { url: "/a.mp4" }, videoAlt: { url: "/a.webm" }, videoMobile: { url: "/m.mp4" }, poster: { url: "/p.jpg" } },
          links: ["/a", "/b", "/c", ""].map((v) => ({ label: `L${v}`, link: url(v) })),
          ...v,
        }),
      },
    });
    const page = (path: string, basePath = "", v?: object) => {
      const t = staged(v);
      return renderToString(<ThemeRoot theme={t} intro metadata={{ theme: t, path, basePath }}>x</ThemeRoot>);
    };

    it("opens on its media with ranked files the browser only fetches once the script picks one", () => {
      const out = page("/");
      expect(out).toMatch(/class="qb-intro-screen" data-staged="" data-stage="media"/);
      expect(out).not.toMatch(/<video[^>]* (src|poster)=/);
      const sources = JSON.parse(out.match(/data-sources="([^"]*)"/)![1]!.replaceAll("&quot;", '"'));
      expect(sources.map((s: { src: string; media?: string }) => [s.src, s.media])).toEqual([["/m.mp4", "(max-width: 639px)"], ["/a.webm", undefined], ["/a.mp4", undefined]]);
      expect(out).not.toMatch(/<video[^>]* loop/);
      expect(page("/", "", { endOn: ["timer"] })).toMatch(/<video[^>]* loop/);
    });

    it("splits the links that lead somewhere over two rows, under the language prefix", () => {
      const nav = page("/nl", "/nl").match(/<nav class="qb-intro-links".*?<\/nav>/)![0];
      expect(nav.match(/<div>/g)).toHaveLength(2);
      expect([...nav.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual(["/nl/a", "/nl/b", "/nl/c"]);
    });

    it("stays on the home page of every language when asked to", () => {
      expect(page("/nl", "/nl")).toContain('class="qb-intro-screen"');
      expect(page("/contact")).not.toContain('class="qb-intro-screen"');
      expect(page("/nl/contact", "/nl")).not.toContain('class="qb-intro-screen"');
      expect(page("/contact", "", { pages: "all" })).toContain('class="qb-intro-screen"');
    });

    it("opens on the cover without media", () => {
      expect(page("/", "", { media: {} })).toMatch(/data-stage="cover"(?![^>]*data-media)/);
    });

    const visit = (v: { type?: string; referrer?: string; still?: boolean; stored?: boolean; frequency?: "session" | "visit" | "load"; phone?: boolean }) => {
      const attrs: Record<string, string> = {};
      const video = { dataset: { sources: JSON.stringify([{ src: "/m.webm", type: "video/webm", media: "(max-width: 639px)" }, { src: "/m.mp4", type: "video/mp4", media: "(max-width: 639px)" }, { src: "/a.mp4", type: "video/mp4" }]) }, canPlayType: (t: string) => (t === "video/mp4" ? "maybe" : ""), play: () => undefined, src: "" };
      const screen = { getAttribute: () => "media", hasAttribute: () => false, querySelector: () => video };
      const g = {
        document: {
          documentElement: { setAttribute: (k: string, x: string) => (attrs[k] = x), removeAttribute: (k: string) => delete attrs[k] },
          currentScript: { previousElementSibling: screen },
          referrer: v.referrer ?? "",
        },
        window: { matchMedia: (q: string) => ({ matches: q.includes("reduced-motion") ? Boolean(v.still) : Boolean(v.phone) }), addEventListener: () => undefined },
        performance: { getEntriesByType: () => [{ type: v.type ?? "navigate" }] },
        location: { origin: "https://w.test" },
        sessionStorage: { getItem: () => (v.stored ? "1" : null), setItem: () => undefined },
        setTimeout: () => 0,
        URL,
      };
      new Function(...Object.keys(g), stagedIntroScript(v.frequency ?? "load", true))(...Object.values(g));
      return { stage: attrs["data-qb-intro-stage"], seen: "data-qb-intro-seen" in attrs, src: video.src };
    };

    it("opens on arrival and reload, and fetches nothing when the visit gets no intro", () => {
      const skipped = { stage: undefined, seen: true, src: "" };
      expect(visit({})).toEqual({ stage: "media", seen: false, src: "/a.mp4" });
      expect(visit({ phone: true }).src).toBe("/m.mp4");
      expect(visit({ type: "reload", referrer: "https://w.test/a" }).stage).toBe("media");
      expect(visit({ referrer: "https://w.test/a" })).toEqual(skipped);
      expect(visit({ still: true })).toEqual(skipped);
      expect(visit({ frequency: "session", stored: true })).toEqual(skipped);
      expect(visit({ frequency: "visit", referrer: "https://w.test/a", stored: true }).stage).toBe("media");
    });
  });

  it("starts dual themes in their main mode and remembers the visitor's pick only on request", () => {
    const night = woosterTheme;
    const plain = renderToString(<ThemeRoot theme={night}>x</ThemeRoot>);
    expect(plain).toContain('data-mode="system"');
    expect(plain).not.toContain("qb-mode");
    expect(renderToString(<ThemeRoot theme={{ ...night, defaultMode: "dark" }}>x</ThemeRoot>)).toContain('data-mode="dark"');
    expect(renderToString(<ThemeRoot theme={night} rememberMode>x</ThemeRoot>)).toMatch(/data-mode="system"[^>]*><script>[^<]*qb-mode/);
    expect(renderToString(<ThemeRoot theme={hmFroidTheme} rememberMode>x</ThemeRoot>)).not.toContain("qb-mode");
  });

  it("keeps the intro screen CSS off section header intros", () => {
    expect(baseCss).not.toMatch(/\.qb-intro[\s\[{:]/);
  });

  it("opts a page out of the theme's native crossfade when it picks its own", () => {
    expect(html({})).not.toContain("navigation: none");
    expect(html({ transition: b!.id ?? a!.id })).toContain("navigation: none");
    expect(html({ transition: "none" })).toContain("navigation: none");
  });

  it("gives an app screen its own frame and leaves other pages alone", () => {
    expect(html({ kind: "app" })).toMatch(/data-page-kind="app"[^>]*min-height:100svh/);
    for (const props of [{}, { kind: "page" }, { kind: "constructor" }]) expect(html(pageSettings(props))).not.toMatch(/<div[^>]*data-page-kind/);
  });

  it("drops the footer alone from a page that asks for it, and never adds one to an app screen", () => {
    expect(pageFrame({ footer: "hide" })).toEqual({ ...pageKinds.page, footer: false });
    expect(pageFrame(undefined)).toEqual(pageKinds.page);
    expect(pageFrame({ kind: "app", footer: "show" })).toEqual(pageKinds.app);
  });

  it("exposes page fields on the root, except for header and footer groups", () => {
    const fields = (cfg: ReturnType<typeof createEditorConfig>) => Object.keys((cfg.root as { fields: object }).fields);
    expect(fields(createEditorConfig(registry))).toEqual(["title", "kind", "footer", "transition", "effect", "headerTone"]);
    expect(fields(createEditorConfig(registry, { page: false }))).toEqual(["title"]);
    expect(toJsonSchema(registry).properties.root.properties.props).toMatchObject({ properties: { transition: {}, effect: {} } });
  });
});

describe("chat assistant", () => {
  const labels = { launcher: "Chat", title: "Chat", greeting: "Hi there", placeholder: "", send: "", name: "", email: "", contactHint: "", error: "", close: "" };
  const html = (assistant?: { name: string; greeting: string | null; disclaimer: string | null; onRequest: boolean }) =>
    renderToString(<ChatWidget preview siteId="s" position="right" askContact="off" labels={labels} assistant={assistant} />);

  it("labels itself as AI, shows the disclaimer and offers a person", () => {
    const out = html({ name: "Robin", greeting: "Ask away", disclaimer: "No medical advice", onRequest: true });
    for (const part of ["Robin", "AI assistant", "Ask away", "No medical advice", "Talk to a person"]) expect(out).toContain(part);
    expect(out).not.toContain("Hi there");
    expect(html({ name: "Robin", greeting: null, disclaimer: null, onRequest: false })).not.toContain("Talk to a person");
  });

  it("leaves plain live chat alone without an assistant", () => {
    expect(html()).not.toMatch(/qb-chat-(assistant|ai|person)|AI assistant/);
  });
});

describe("tabs", () => {
  const tab = (label: string, anchor: string, body: string) => ({ label, anchor, content: [{ type: "Text", props: { id: `t-${body}`, body: `<p>${body}</p>` } }] });
  const render = (...tabs: ReturnType<typeof tab>[]) =>
    renderToString(<QuboRender data={doc({ type: "Tabs", props: { ...instantiate(registry, "Tabs").props, id: "legal", tabs } } as SlotNode)} registry={registry} metadata={{ locale: "nl-BE" }} />);

  it("sends every panel readable in order, each under its own heading", () => {
    const html = render(tab("Terms", "terms", "one"), tab("Privacy", "", "two"));
    expect(html).not.toContain("hidden");
    const order = ["<h2", "Terms", "<p>one", "<h2", "Privacy", "<p>two"];
    let at = html.indexOf('role="tabpanel"');
    for (const part of order) expect((at = html.indexOf(part, at + 1))).toBeGreaterThan(-1);
    expect(html).toContain('aria-label="Tabbladen"');
  });

  it("names panels by their anchor, and never twice", () => {
    const html = render(tab("Terms", "terms", "one"), tab("Copy", "terms", "two"));
    const ids = [...html.matchAll(/role="tabpanel" id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["terms", "legal-2"]);
    expect([...html.matchAll(/aria-controls="([^"]+)"/g)].map((m) => m[1])).toEqual(ids);
  });
});

describe("numbered text", () => {
  it("names the articles in the language of the page, and leaves other text alone", () => {
    const html = (numbered: boolean) => renderToString(<QuboRender data={doc({ type: "Text", props: { id: "t", body: "<h2>Scope</h2>", numbered } } as SlotNode)} registry={registry} metadata={{ locale: "nl-BE" }} />);
    expect(html(true)).toMatch(/class="qb-prose[^"]*qb-numbered[^"]*"[^>]*--qb-article:&quot;Artikel&quot;/);
    expect(html(false)).not.toMatch(/numbered|article/);
  });
});
