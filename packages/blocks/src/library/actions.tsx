import type { CSSProperties } from "react";
import { defineBlock, f, linkTarget, nodeRoot, spaceStepNames, whatsappHref, type RenderMetadata } from "../core";
import { IconGlyph } from "./icons";
import { Empty } from "./shared";
import { trackingField, trackingStyle } from "./type";

const platforms = [
  { value: "instagram", label: "Instagram", icon: "instagram", brand: "linear-gradient(135deg, #833ab4, #e1306c, #f77737)", profile: "https://www.instagram.com/" },
  { value: "tiktok", label: "TikTok", icon: "tiktok", brand: "#000", profile: "https://www.tiktok.com/@" },
  { value: "facebook", label: "Facebook", icon: "facebook", brand: "#1877f2", profile: "https://www.facebook.com/" },
  { value: "whatsapp", label: "WhatsApp", icon: "whatsapp", brand: "#25d366", profile: "" },
  { value: "youtube", label: "YouTube", icon: "youtube", brand: "#f00", profile: "https://www.youtube.com/@" },
  { value: "linkedin", label: "LinkedIn", icon: "linkedin", brand: "#0a66c2", profile: "https://www.linkedin.com/company/" },
  { value: "x", label: "X", icon: "x-brand", brand: "#000", profile: "https://x.com/" },
  { value: "pinterest", label: "Pinterest", icon: "pinterest", brand: "#e60023", profile: "https://www.pinterest.com/" },
  { value: "email", label: "E-mail", icon: "mail", profile: "" },
  { value: "phone", label: "Phone", icon: "phone", profile: "" },
] as const;
type Platform = (typeof platforms)[number]["value"];

/** A full address as typed, or one built from a handle, number or e-mail. */
export function socialHref(platform: Platform, raw: string): string | undefined {
  const v = raw.trim();
  if (!v) return undefined;
  if (/^(https?:|mailto:|tel:)/i.test(v)) return v;
  if (platform === "email") return `mailto:${v}`;
  if (platform === "phone") return `tel:${v.replace(/[^\d+]/g, "")}`;
  if (/^[\w-]+(\.[\w-]+)+\//.test(v)) return `https://${v}`;
  if (platform === "whatsapp") return whatsappHref(v);
  return `${platforms.find((p) => p.value === platform)!.profile}${encodeURIComponent(v.replace(/^@/, ""))}`;
}

export const SocialLinks = defineBlock({
  name: "SocialLinks",
  label: "Social links",
  description: "Row of links to the business's profiles, WhatsApp, e-mail and phone, as icons, icons with names, or tiles in the colours of each network.",
  category: "elements",
  icon: "share-2",
  keywords: ["social", "instagram", "tiktok", "facebook", "whatsapp", "follow"],
  fields: {
    items: f.list(
      {
        platform: f.select(platforms.map(({ value, label }) => ({ value, label })), { label: "Platform", default: "instagram", display: "select" }),
        url: f.text({ label: "Address, handle or number", translatable: false, placeholder: "https://www.instagram.com/yourname" }),
        label: f.text({ label: "Name shown (the platform's when empty)", inline: false }),
        icon: f.icon({ label: "Icon (the platform's when empty)" }),
      },
      { label: "Links", summary: "platform", itemLabel: "Link", max: 12, default: [{ platform: "instagram" }, { platform: "facebook" }, { platform: "whatsapp" }] },
    ),
    look: f.select([{ value: "icon", label: "Icons" }, { value: "icon-label", label: "Icons and names" }, { value: "tiles", label: "Brand tiles" }], { label: "Look", default: "icon", group: "style" }),
    size: f.select(["sm", "md", "lg"], { label: "Size", default: "md", group: "style" }),
    tone: f.select([{ value: "default", label: "Text colour" }, { value: "muted", label: "Muted" }, { value: "accent", label: "Link colour" }], { label: "Colour", default: "default", group: "style" }),
    gap: f.select([{ value: "auto", label: "Standard" }, ...spaceStepNames], { label: "Space between links", default: "auto", group: "layout", display: "select" }),
    tracking: trackingField("Letter spacing of the names"),
    labelShadow: f.preset("textShadow", { label: "Shadow under the names" }),
  },
  render: ({ items, look, size, tone, gap, tracking, labelShadow }, ctx) => {
    const links = items.map((item) => ({ ...item, href: socialHref(item.platform, item.url), of: platforms.find((p) => p.value === item.platform)! })).filter((l) => l.href || ctx.isEditing);
    if (!links.length) return <Empty label="Add a social link" ctx={ctx} root={nodeRoot(ctx)} />;
    const spaced = gap === "auto" ? {} : { "data-gap": "", style: { "--qb-social-gap": `var(--qb-gap-${gap})` } as CSSProperties };
    const name = trackingStyle(tracking);
    return (
      <ul {...nodeRoot(ctx)} className="qb-social" data-look={look} data-size={size} data-tone={tone} {...spaced}>
        {links.map(({ href, label, icon, of }, i) => (
          <li key={i}>
            <a href={ctx.isEditing ? undefined : href} aria-label={look === "icon" ? label || of.label : undefined} {...(href?.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
              {look === "tiles" ? (
                <span className="qb-social-tile" style={"brand" in of ? { background: of.brand } : undefined}>
                  <IconGlyph name={icon || of.icon} size="1.5em" />
                </span>
              ) : (
                <IconGlyph name={icon || of.icon} size="1.25em" />
              )}
              {look !== "icon" ? <span className={name.className} style={name.style} data-text-shadow={labelShadow || undefined}>{label || of.label}</span> : null}
            </a>
          </li>
        ))}
      </ul>
    );
  },
});

const topWords: Record<string, string> = { en: "Back to top", fr: "Retour en haut", nl: "Terug naar boven" };
const topWord = (meta: RenderMetadata) => topWords[(meta.locale || meta.site?.locale || "en").slice(0, 2).toLowerCase()] ?? topWords.en!;

export const ScrollTop = defineBlock({
  name: "ScrollTop",
  label: "Back to top",
  description: "Round button in the corner of the screen that appears after one screen of scrolling. Put it in the overlay to have it on every page.",
  category: "elements",
  icon: "arrow-up",
  keywords: ["scroll", "top", "floating"],
  fields: {
    label: f.text({ label: "Name for screen readers (the site's language when empty)", inline: false }),
    icon: f.icon({ label: "Icon", default: "arrow-up" }),
    position: f.select([{ value: "bottom-end", label: "Bottom right" }, { value: "bottom-start", label: "Bottom left" }], { label: "Position", default: "bottom-end", group: "layout" }),
    size: f.select([{ value: "sm", label: "Small (40 px)" }, { value: "md", label: "Medium (48 px)" }, { value: "lg", label: "Large (56 px)" }], { label: "Size", default: "md", group: "style" }),
    offset: f.number({ label: "Distance from the corner", unit: "px", min: 0, max: 80, default: 20, group: "layout" }),
    buttonStyle: f.buttonStyle({ label: "Button style" }),
    emphasis: f.emphasis({ label: "Emphasis", default: "primary" }),
  },
  render: ({ label, icon, position, size, offset, buttonStyle, emphasis }, ctx) => (
    <a
      {...nodeRoot(ctx)}
      className="qb-button qb-scroll-top"
      href={ctx.isEditing ? undefined : "#"}
      aria-label={label || topWord(ctx.metadata)}
      data-position={position}
      data-size={size === "md" ? undefined : size}
      style={offset === 20 ? undefined : ({ "--qb-top-offset": `${offset}px` } as CSSProperties)}
      data-emphasis={emphasis}
      data-button-style={buttonStyle || undefined}
      {...linkTarget({ kind: "action", value: "scroll-top" })}
    >
      <IconGlyph name={icon || "arrow-up"} size="1.25em" />
    </a>
  ),
});

export const actionBlocks = [SocialLinks, ScrollTop];
