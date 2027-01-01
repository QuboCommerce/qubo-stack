import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { resolveLink, type RenderMetadata } from "./context";
import type { LinkValue } from "./fields";

const escapeAttribute = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** Turns the internal links of stored HTML (`page:about`, `product:fridge`) into paths, in the language being rendered. */
export function resolveBodyLinks(html: string, metadata: RenderMetadata): string {
  return html.replace(/(<a\b[^>]*?\shref=")(page|product):([^"]*)"/g, (_, start: string, kind: LinkValue["kind"], value: string) => {
    const [target = "", hash] = value.split("#");
    const href = resolveLink({ kind, value: target }, metadata) ?? "/";
    return `${start}${escapeAttribute(hash ? `${href}#${hash}` : href)}"`;
  });
}

/** What the editor library put on every link before links had a control of their own. */
const EDITOR_DEFAULT_REL = "noopener noreferrer nofollow";

/**
 * Links of a rich text field as they go on the page. A link inside the site opens in the
 * same tab and passes its weight on, unless a new tab was asked for; one to another site
 * always carries `rel="noopener"`.
 */
export function richtextLinks(html: string, metadata: RenderMetadata): string {
  return html.replace(/<a\b[^>]*>/g, (tag) => {
    const href = /\shref="([^"]*)"/.exec(tag)?.[1] ?? "";
    const internal = /^(\/(?!\/)|#|page:|product:)/.test(href);
    const external = /^(https?:)?\/\//i.test(href);
    if (!internal && !external) return tag;
    const rel = /\srel="([^"]*)"/.exec(tag)?.[1];
    const blank = /\starget="_blank"/.test(tag) && !(internal && rel === EDITOR_DEFAULT_REL);
    const bare = tag.replace(/\s(target|rel)="[^"]*"/g, "");
    const attributes = `${blank ? ' target="_blank"' : ""}${blank || external ? ' rel="noopener"' : ""}`;
    return resolveBodyLinks(`${bare.slice(0, -1)}${attributes}>`, metadata);
  });
}

/** Applies `richtextLinks` to a rich text prop as Puck hands it over: elements that carry the HTML in `content`. */
export function withRichtextLinks(value: ReactNode, metadata: RenderMetadata): ReactNode {
  if (!isValidElement(value)) return value;
  const props = (value as ReactElement<Record<string, unknown>>).props;
  const next: Record<string, unknown> = {};
  if (typeof props.content === "string") next.content = richtextLinks(props.content, metadata);
  if (isValidElement(props.fallback)) next.fallback = withRichtextLinks(props.fallback, metadata);
  if (isValidElement(props.children)) next.children = withRichtextLinks(props.children, metadata);
  return cloneElement(value as ReactElement<Record<string, unknown>>, next);
}
