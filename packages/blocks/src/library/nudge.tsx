import { defineBlock, f, nodeRoot, resolveLink, SurfaceLayers, type LinkValue, type RenderMetadata } from "../core";
import type { NudgeConfig, NudgeTrigger } from "../runtime/nudges";

const words = {
  en: { close: "Close", name: "Message" },
  fr: { close: "Fermer", name: "Message" },
  nl: { close: "Sluiten", name: "Bericht" },
};
const wordsOf = (meta: RenderMetadata) => words[(meta.locale || meta.site?.locale || "en").slice(0, 2).toLowerCase() as keyof typeof words] ?? words.en;

const node = (type: string, props: Record<string, unknown>) => ({ type, props });
const text = (body: string) => node("Text", { body: `<p>${body}</p>` });

const triggerNames = {
  load: "load",
  delay: "delay",
  idle: "idle",
  scroll: "scroll",
  exitIntent: "exit-intent",
  afterNavigation: "after-navigation",
} as const satisfies Record<string, NudgeTrigger>;

/** Page links as the browser sees them; a row without a page is not the home page. */
const paths = (list: { page: LinkValue }[], meta: RenderMetadata) =>
  list.flatMap(({ page }) => {
    const href = page?.value ? resolveLink(page, meta) : undefined;
    return href?.startsWith("/") ? [href] : [];
  });

export const Nudge = defineBlock({
  name: "Nudge",
  kind: "layout",
  label: "Nudge",
  description:
    "A message that comes up by itself: a toast, banner, card, modal or sheet with any content, shown at a chosen moment to chosen visitors and not more often than set. Put it in the overlay to have it on every page. Without JavaScript it stays away.",
  category: "layout",
  icon: "message-square",
  keywords: ["popup", "toast", "banner", "modal", "sheet", "promo", "announcement", "overlay"],
  fields: {
    content: f.slot({
      label: "Content",
      default: [text("Write a short message."), node("Button", { label: "Read more", link: { kind: "page", value: "" }, size: "sm" })],
      disallow: ["Nudge"],
    }),
    label: f.text({ label: "Name for screen readers (\"Message\" when empty)", inline: false }),
    form: f.select(
      [
        { value: "toast", label: "Toast" },
        { value: "banner", label: "Banner" },
        { value: "card", label: "Card" },
        { value: "modal", label: "Modal (blocks the page)" },
        { value: "sheet", label: "Sheet (blocks the page)" },
      ],
      { label: "Form", default: "toast", group: "layout" },
    ),
    position: f.select(
      [
        { value: "top", label: "Top" },
        { value: "top-start", label: "Top left" },
        { value: "top-end", label: "Top right" },
        { value: "bottom", label: "Bottom" },
        { value: "bottom-start", label: "Bottom left" },
        { value: "bottom-end", label: "Bottom right" },
      ],
      { label: "Position", description: "A modal is always in the middle; a banner only uses top or bottom.", default: "bottom", group: "layout" },
    ),
    scheme: f.scheme({ label: "Color scheme" }),
    surface: f.preset("surface", { label: "Surface", group: "style" }),
    when: f.group(
      {
        triggers: f.group(
          {
            load: f.toggle({ label: "When the page has loaded" }),
            delay: f.toggle({ label: "After a delay" }),
            idle: f.toggle({ label: "When the page is at rest", default: true }),
            scroll: f.toggle({ label: "After scrolling" }),
            exitIntent: f.toggle({ label: "When the mouse leaves the page (computers)" }),
            afterNavigation: f.toggle({ label: "After going from one page to another" }),
          },
          { label: "Moments", description: "The first one that happens shows the nudge. With none on it never shows.", collapsed: false },
        ),
        delay: f.duration({ label: "Delay", description: "For the moment After a delay.", default: 5000, max: 300000 }),
        scrollPercent: f.number({ label: "Scrolled (% of the page)", description: "For the moment After scrolling.", default: 50, min: 1, max: 100 }),
        pages: f.select(
          [
            { value: "all", label: "All pages" },
            { value: "include", label: "Only the pages listed" },
            { value: "exclude", label: "All but the pages listed" },
          ],
          { label: "Pages", default: "all" },
        ),
        pageList: f.list({ page: f.link({ label: "Page", default: { kind: "page", value: "" } }) }, { label: "Pages listed", itemLabel: "Page" }),
      },
      { label: "When", group: "advanced", collapsed: false },
    ),
    who: f.group(
      {
        displayMode: f.select(
          [
            { value: "any", label: "Everywhere" },
            { value: "browser", label: "In the browser" },
            { value: "standalone", label: "In the installed app" },
          ],
          { label: "Opened in", default: "any" },
        ),
        device: f.select(
          [
            { value: "any", label: "All devices" },
            { value: "mobile", label: "Phones" },
            { value: "desktop", label: "Tablets and computers" },
          ],
          { label: "Device", default: "any" },
        ),
        newVisitor: f.select(
          [
            { value: "any", label: "Everyone" },
            { value: "new", label: "On a first visit" },
            { value: "returning", label: "On later visits" },
          ],
          { label: "Visitor", default: "any" },
        ),
        consent: f.select(
          [
            { value: "any", label: "Not needed" },
            { value: "functional", label: "Functional" },
            { value: "analytics", label: "Analytics" },
            { value: "marketing", label: "Marketing" },
          ],
          { label: "Cookie consent needed", default: "any" },
        ),
      },
      { label: "Who", group: "advanced" },
    ),
    frequency: f.group(
      {
        cooldownDays: f.number({ label: "Days before it shows again (0 is every page)", default: 7, min: 0, max: 365 }),
        maxShows: f.number({ label: "Most times per visitor (0 is no limit)", default: 0, min: 0, max: 1000 }),
      },
      { label: "How often", group: "advanced" },
    ),
    dismiss: f.select(
      [
        { value: "both", label: "Button and swipe" },
        { value: "button", label: "Button" },
        { value: "swipe", label: "Swipe (button on computers)" },
      ],
      { label: "Closing", default: "both", group: "advanced" },
    ),
    closeOnAction: f.toggle({ label: "Close when a button or link in it is used", default: true, group: "advanced" }),
    hideAfter: f.duration({ label: "Close by itself after (0 stays)", default: 0, max: 60000, group: "advanced" }),
  },
  presets: [
    {
      id: "offer-toast",
      label: "Offer toast",
      description: "One line and a link at the top of the screen, gone after ten seconds and back after a week.",
      props: {
        form: "toast",
        position: "top",
        hideAfter: 10000,
        content: [text("Give a gift card to someone you love."), node("Button", { label: "See gift cards", link: { kind: "page", value: "" }, size: "sm" })],
      },
    },
    {
      id: "announcement",
      label: "Announcement banner",
      description: "A line across the bottom of the screen, such as holiday closing dates.",
      props: { form: "banner", position: "bottom", content: [text("We are closed from 1 to 15 August.")] },
    },
    {
      id: "leaving-offer",
      label: "Offer before leaving",
      description: "A modal when the mouse leaves the page or after half of it was read.",
      props: {
        form: "modal",
        when: { triggers: { idle: false, exitIntent: true, scroll: true } },
        frequency: { cooldownDays: 30 },
        content: [
          node("Heading", { text: "Before you go", level: "h2", size: "3" }),
          text("Tell visitors what they would miss."),
          node("Button", { label: "See the offer", link: { kind: "page", value: "" } }),
        ],
      },
    },
  ],
  render: ({ content: Content, label, form, position, scheme, surface, when, who, frequency, dismiss, closeOnAction, hideAfter }, ctx) => {
    const w = wordsOf(ctx.metadata);
    const [edge, side] = position.split("-");
    const config: NudgeConfig = {
      id: ctx.id ?? "",
      triggers: (Object.keys(triggerNames) as (keyof typeof triggerNames)[]).filter((k) => when.triggers[k]).map((k) => triggerNames[k]),
      delay: when.delay,
      scroll: when.scrollPercent,
      pages: when.pages,
      paths: when.pages === "all" ? [] : paths(when.pageList, ctx.metadata),
      display: who.displayMode,
      device: who.device,
      visitor: who.newVisitor,
      consent: who.consent,
      cooldown: frequency.cooldownDays,
      max: frequency.maxShows,
      dismiss,
      closeOnAction,
      hideAfter,
    };
    return (
      <dialog
        {...nodeRoot(ctx)}
        className="qb-nudge"
        aria-label={label || w.name}
        open={ctx.isEditing || undefined}
        data-form={form}
        data-edge={form === "modal" ? "bottom" : edge}
        data-side={side}
        data-dismiss={dismiss}
        data-scheme={scheme || undefined}
        data-surface-host={surface ? "" : undefined}
        data-qb-nudge={JSON.stringify(config)}
        suppressHydrationWarning
      >
        <SurfaceLayers theme={ctx.metadata.theme} surface={surface} />
        <button type="button" className="qb-nudge-close" aria-label={w.close} data-qb-nudge-close="">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <Content className="qb-stack qb-nudge-content" />
      </dialog>
    );
  },
});

export const nudgeBlocks = [Nudge];
