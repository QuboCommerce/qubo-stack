import { describe, expect, it } from "bun:test";
import { renderToString } from "react-dom/server";
import { registry } from "../library";
import { countVisit, createNudges, onPage, suits, type NudgeConfig, type NudgeVisitor } from "../runtime";

const DAY = 24 * 60 * 60 * 1000;
const base: NudgeConfig = {
  id: "a", triggers: ["load"], delay: 0, scroll: 50, pages: "all", paths: [], display: "any", device: "any",
  visitor: "any", consent: "any", cooldown: 7, max: 0, dismiss: "both", closeOnAction: true, hideAfter: 0,
};
const nudge = (patch: Partial<NudgeConfig> = {}) => ({ ...base, ...patch });

function memory() {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
}

/** One page view; `clock` and `storage` live on between views. */
function view(clock: { t: number }, storage: Parameters<typeof createNudges>[0]["storage"], visible: (c: NudgeConfig) => boolean = () => true) {
  const shown: string[] = [];
  const nudges = createNudges({ now: () => clock.t, storage, open: (c) => visible(c) && shown.push(c.id) > 0 });
  return { shown, nudges };
}

describe("nudge schedule", () => {
  it("shows once per page view whichever trigger comes first, with one cooldown for all of them", () => {
    const clock = { t: 1_000 };
    const storage = memory();
    const config = nudge({ triggers: ["idle", "after-navigation"] });
    const first = view(clock, storage);
    first.nudges.ready();
    first.nudges.fire(config);
    first.nudges.closed();
    first.nudges.fire(config);
    expect(first.shown).toEqual(["a"]);

    clock.t += 7 * DAY - 1;
    const second = view(clock, storage);
    second.nudges.ready();
    second.nudges.fire(config);
    expect(second.shown).toEqual([]);

    clock.t += 1;
    const third = view(clock, storage);
    third.nudges.ready();
    third.nudges.fire(config);
    expect(third.shown).toEqual(["a"]);
  });

  it("holds nudges until the page is ready and shows them one after another", () => {
    const { shown, nudges } = view({ t: 0 }, memory());
    nudges.fire(nudge({ id: "a" }));
    nudges.fire(nudge({ id: "b" }));
    expect(shown).toEqual([]);
    nudges.ready();
    expect(shown).toEqual(["a"]);
    nudges.closed();
    expect(shown).toEqual(["a", "b"]);
  });

  it("does not count or wait for a nudge that could not appear", () => {
    const storage = memory();
    const { shown, nudges } = view({ t: 0 }, storage, (c) => c.id !== "hidden");
    nudges.ready();
    nudges.fire(nudge({ id: "hidden" }));
    nudges.fire(nudge({ id: "b" }));
    expect(shown).toEqual(["b"]);
    expect([...storage.map.keys()]).toEqual(["qb-nudge:b"]);
  });

  it("stops after the maximum number of times, also without a cooldown", () => {
    const clock = { t: 0 };
    const storage = memory();
    const seen = [1, 2, 3].map(() => {
      const { shown, nudges } = view(clock, storage);
      nudges.ready();
      nudges.fire(nudge({ cooldown: 0, max: 2 }));
      return shown.length;
    });
    expect(seen).toEqual([1, 1, 0]);
  });

  it("stays away when a limit cannot be remembered, and needs no storage without limits", () => {
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    for (const storage of [broken, null]) {
      const { shown, nudges } = view({ t: 0 }, storage);
      nudges.ready();
      nudges.fire(nudge({ id: "limited" }));
      nudges.fire(nudge({ id: "free", cooldown: 0 }));
      expect(shown).toEqual(["free"]);
    }
  });

  it("ignores a damaged record and one from a clock that ran ahead", () => {
    const storage = memory();
    storage.map.set("qb-nudge:a", "{oops");
    storage.map.set("qb-nudge:b", JSON.stringify({ n: 1, t: 400 * DAY }));
    const { shown, nudges } = view({ t: DAY }, storage);
    nudges.ready();
    nudges.fire(nudge({ id: "a" }));
    nudges.closed();
    nudges.fire(nudge({ id: "b" }));
    expect(shown).toEqual(["a", "b"]);
  });
});

describe("who and where", () => {
  it("matches pages by path, whatever the slash or encoding", () => {
    const paths = ["/booking", "/fr/idées/"];
    expect(onPage("/booking/", { pages: "include", paths })).toBe(true);
    expect(onPage("/fr/id%C3%A9es", { pages: "include", paths })).toBe(true);
    expect(onPage("/booking/late", { pages: "include", paths })).toBe(false);
    expect(onPage("/booking", { pages: "exclude", paths })).toBe(false);
    expect(onPage("/", { pages: "exclude", paths: ["/"] })).toBe(false);
    expect(onPage("/", { pages: "include", paths: [] })).toBe(false);
  });

  it("asks for the display mode, device, visitor and consent that were set", () => {
    const visitor: NudgeVisitor = { standalone: false, mobile: true, returning: () => false, agreed: (c) => c === "functional" };
    const ok = (patch: Partial<NudgeConfig>) => suits(nudge(patch), visitor);
    expect(ok({})).toBe(true);
    expect(ok({ display: "browser", device: "mobile", visitor: "new", consent: "functional" })).toBe(true);
    expect(ok({ display: "standalone" })).toBe(false);
    expect(ok({ device: "desktop" })).toBe(false);
    expect(ok({ visitor: "returning" })).toBe(false);
    expect(ok({ consent: "marketing" })).toBe(false);
  });

  it("calls someone returning from their second visit on, not their second page", () => {
    const storage = memory();
    expect(countVisit(storage, 0)).toBe(1);
    expect(countVisit(storage, 20 * 60_000)).toBe(1);
    expect(countVisit(storage, 45 * 60_000)).toBe(1);
    expect(countVisit(storage, 80 * 60_000)).toBe(2);
    expect(countVisit(storage, 81 * 60_000)).toBe(2);
  });
});

describe("Nudge block", () => {
  const render = (props: Record<string, unknown>, puck: Record<string, unknown> = {}) => {
    const def = registry.get("Nudge")!;
    return renderToString(def.component({ ...def.defaults, id: "n1", content: () => <p>Hi</p>, ...props, puck: { metadata: {}, ...puck } }) as never);
  };
  const config = (html: string): NudgeConfig => JSON.parse(html.match(/data-qb-nudge="([^"]*)"/)![1]!.replaceAll("&quot;", '"'));

  it("arrives closed with its rules, and page links in the address form of the page's language", () => {
    const html = render(
      { when: { ...(registry.get("Nudge")!.defaults.when as object), triggers: { idle: true, afterNavigation: true }, pages: "include", pageList: [{ page: { kind: "page", value: "pricing" } }, { page: { kind: "page", value: "home" } }, { page: { kind: "page", value: "" } }] } },
      { metadata: { basePath: "/fr", locale: "fr-BE", links: { "page:pricing": "/fr/tarifs" } } },
    );
    expect(html).not.toMatch(/<dialog[^>]* open/);
    expect(html).toContain('aria-label="Fermer"');
    expect(config(html)).toMatchObject({ id: "n1", triggers: ["idle", "after-navigation"], paths: ["/fr/tarifs", "/fr"] });
  });

  it("is open in the editor", () => {
    expect(render({ form: "modal" }, { isEditing: true })).toMatch(/<dialog[^>]* open/);
  });
});
