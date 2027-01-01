import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { bookingPlan, instantiate, type BookingMode, type BookingProvider, type RenderMetadata } from "..";
import { registry } from "../library";
import { QuboRender } from "../render";

const COMPANY = "AJt97kNwtmNwoKtaGUE7vnoT";
const plan = (provider: BookingProvider, account: string, mode: BookingMode = "widget", salonized?: string) => bookingPlan(provider, { account, mode, accounts: { salonized } });

describe("bookingPlan", () => {
  it("opens the Salonized services from a name, a full address or the site's integration", () => {
    const frame = "https://lume-2.salonized.com/services?layout=embed";
    expect(plan("salonized", "lume-2", "services")?.frame).toBe(frame);
    expect(plan("salonized", " https://lume-2.salonized.com/services?x=1 ", "services")?.frame).toBe(frame);
    expect(plan("salonized", "", "services", "lume-2")?.frame).toBe(frame);
    expect(plan("salonized", "own", "services", "lume-2")?.frame).toBe("https://own.salonized.com/services?layout=embed");
    expect(plan("salonized", "", "services")).toBeNull();
  });

  it("starts the widget with a company id only, and uses the embed that works otherwise", () => {
    expect(plan("salonized", COMPANY, "widget", "lume-2")).toMatchObject({ widget: { company: COMPANY }, link: "https://lume-2.salonized.com/" });
    expect(plan("salonized", COMPANY)?.link).toBe(`https://widget.salonized.com/widget?company=${COMPANY}`);
    expect(plan("salonized", COMPANY, "services")?.widget?.company).toBe(COMPANY);
    expect(plan("salonized", COMPANY, "services", "lume-2")?.widget).toBeUndefined();
    expect(plan("salonized", "lume-2", "widget")?.frame).toContain("/services");
  });

  it("refuses accounts that would lead somewhere else", () => {
    for (const account of ["evil.com/x", "a.b", "x\" onload=", "lume-2.salonized.com.evil.com"]) expect(plan("salonized", account)).toBeNull();
    for (const account of ["", "../x", "evil.com", "a b"]) expect(plan("calendly", account)).toBeNull();
    for (const account of ["javascript:alert(1)", "http://calendly.com/x", "nope"]) expect(plan("url", account)).toBeNull();
  });

  it("frames an allowed address and links to any other", () => {
    expect(plan("calendly", "https://calendly.com/an/30min?x=1")?.frame).toBe("https://calendly.com/an/30min");
    expect(plan("url", "https://calendly.com/an")?.frame).toBe("https://calendly.com/an");
    expect(plan("url", "https://youtu.be/abc")?.consent).toBe("marketing");
    expect(plan("url", "https://book.example.com/a")).toEqual({ name: "book.example.com", consent: "functional", link: "https://book.example.com/a" });
  });
});

describe("Booking section", () => {
  const consent = { categories: [], texts: { categoryLabels: {}, categoryHelp: {}, placeholderTitle: "Held back", placeholderBody: "Why", placeholderButton: "Allow" } } as unknown as RenderMetadata["consent"];
  const render = (props: Record<string, unknown>, metadata: RenderMetadata = {}) =>
    renderToStaticMarkup(<QuboRender registry={registry} data={{ root: { props: {} }, content: [instantiate(registry, "Booking", { props })] }} metadata={metadata} />);
  const edit = (props: Record<string, unknown>) => {
    const def = registry.get("Booking")!;
    return renderToStaticMarkup(def.component({ ...def.defaults, id: "n1", ...props, puck: { metadata: {}, isEditing: true } }) as never);
  };

  it("loads directly without a banner, and waits with a link beside it when there is one", () => {
    const props = { account: "lume-2", mode: "services", fallbackLabel: "Boek online" };
    expect(render(props)).toContain('<iframe src="https://lume-2.salonized.com/services?layout=embed"');
    const held = render(props, { consent });
    expect(held).toContain('data-qb-consent="functional"');
    expect(held).not.toContain(' src="https');
    expect(held).toContain('<a href="https://lume-2.salonized.com/" target="_blank" rel="noopener noreferrer">Boek online</a>');
  });

  it("prefers the section's own link", () => {
    expect(render({ account: "lume-2", fallbackLink: { kind: "phone", value: "+32 2 123" } }, { consent })).toContain('href="tel:+322123"');
  });

  it("writes a height per breakpoint", () => {
    const html = render({ account: "lume-2", height: { base: { v: 90, u: "svh" }, lg: { v: 800, u: "px" } } });
    expect(html).toContain("--qb-r-minh:90svh");
    expect(html).toContain("--qb-r-minh-lg:800px");
  });

  it("is a button in link mode, asks for no consent, and shows nothing without an account", () => {
    const html = render({ provider: "url", account: "https://book.example.com/a" }, { consent });
    expect(html).toContain('class="qb-button" data-emphasis="primary" href="https://book.example.com/a" target="_blank"');
    expect(html).not.toContain("qb-consent-gate");
    expect(render({})).not.toContain("qb-booking");
  });

  it("never carries the widget script into the editor", () => {
    const html = edit({ account: COMPANY });
    expect(html).toContain("not in the editor");
    expect(html).toContain("min-height:800px");
    expect(html).not.toContain("data-qb-booking");
  });
});
