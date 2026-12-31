import { Render } from "@puckeditor/core";
import { createElement } from "react";
import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it } from "bun:test";
import { instantiate, registry, richtextLinks, toPuckConfig } from "../index";

const nl = { basePath: "/nl", links: { "page:contact": "/nl/contacteer-ons" } };

describe("links in rich text", () => {
  it("open in the same tab inside the site, by page or by path", () => {
    expect(richtextLinks('<p><a href="page:contact#form">x</a></p>', nl)).toBe('<p><a href="/nl/contacteer-ons#form">x</a></p>');
    expect(richtextLinks('<a target="_blank" rel="noopener noreferrer nofollow" href="/about">x</a>', {})).toBe('<a href="/about">x</a>');
  });

  it("keep a new tab that was asked for", () => {
    expect(richtextLinks('<a target="_blank" href="page:contact">x</a>', {})).toBe('<a href="/contact" target="_blank" rel="noopener">x</a>');
  });

  it("carry noopener to other sites, and leave mail and phone alone", () => {
    expect(richtextLinks('<a href="https://example.com">x</a>', {})).toBe('<a href="https://example.com" rel="noopener">x</a>');
    expect(richtextLinks('<a href="//example.com" target="_blank">x</a>', {})).toBe('<a href="//example.com" target="_blank" rel="noopener">x</a>');
    expect(richtextLinks('<a href="mailto:a@b.be">x</a>', {})).toBe('<a href="mailto:a@b.be">x</a>');
  });

  it("reach the page that way through Puck's own renderer", async () => {
    const body = '<p><a href="page:contact">in</a> <a href="https://example.com" target="_blank">out</a></p>';
    const node = instantiate(registry, "Text", { props: { body } });
    const config = toPuckConfig(registry, { mode: "render" });
    const stream = await renderToReadableStream(createElement(Render, { config, data: { root: {}, content: [node] } as never, metadata: nl }));
    await stream.allReady;
    const html = await new Response(stream).text();
    const anchors = (html.match(/<a [^>]*>/g) ?? []).map((tag) => [/href="([^"]*)"/.exec(tag)?.[1], /target="([^"]*)"/.exec(tag)?.[1], /rel="([^"]*)"/.exec(tag)?.[1]]);
    expect(anchors.length).toBeGreaterThanOrEqual(2);
    for (const a of anchors) expect(a).toEqual(a[0] === "/nl/contacteer-ons" ? ["/nl/contacteer-ons", undefined, undefined] : ["https://example.com", "_blank", "noopener"]);
  });
});
