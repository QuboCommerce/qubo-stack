import { defineSection, f, linkTarget, mapResponsive, resolveLink, responsiveStyle, textOf, type BlockContext } from "../../core";
import { bookingPlan, bookingProviders, type BookingPlan } from "../booking";
import { consentGate } from "../consent";
import { IconGlyph } from "../icons";
import { cx, radiusOptions } from "../shared";
import { header, SectionHeader } from "./header";

/** What the canvas shows instead of a widget it does not load, or of one that has no account. */
function editorNote(plan: BookingPlan | null, provider: string, mode: string): string | null {
  if (!plan) {
    if (provider === "salonized")
      return mode === "widget"
        ? "Fill in your Salonized company id to show the booking widget. With only an account in Settings > Integrations, visitors get the list of services."
        : "Shows the Salonized account from Settings > Integrations. Fill in an account here to use another one.";
    return provider === "calendly" ? "Fill in your Calendly name or link" : "Fill in an address that starts with https://";
  }
  if (plan.widget) return `${plan.name} booking widget. It loads on the site, not in the editor.`;
  if (mode === "widget" && provider === "salonized") return "The Salonized widget needs your company id. With this account, visitors get the list of services.";
  return null;
}

function Frame({ plan, title, label, href, ctx }: { plan: BookingPlan; title: string; label: string; href: string | undefined; ctx: BlockContext }) {
  const { widget, frame } = plan;
  return consentGate(ctx, { category: plan.consent, link: href ? { href, label } : undefined }, ({ load }) =>
    widget ? (
      <div
        className="qb-booking-widget"
        data-qb-booking={widget.provider}
        data-script={widget.script}
        data-company={widget.company}
        data-language={(ctx.metadata.locale ?? "en").slice(0, 2).toLowerCase()}
        suppressHydrationWarning
      >
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {label}
          </a>
        ) : null}
      </div>
    ) : (
      <iframe {...load(frame!)} title={title} loading="lazy" allow="payment" style={ctx.isEditing ? { pointerEvents: "none" } : undefined} />
    ),
  );
}

export const Booking = defineSection({
  name: "Booking",
  label: "Booking",
  description: "Online booking from Salonized, Calendly or another allowed address: the full widget, the list of services, or a button. Waits for the visitor's cookie choice and keeps a link beside it.",
  category: "booking",
  requires: ["booking"],
  icon: "calendar",
  keywords: ["appointment", "reservation", "salonized", "calendly", "schedule", "agenda"],
  fields: {
    header: header({ title: "Book an appointment" }),
    provider: f.select(bookingProviders, { label: "Booking tool", default: "salonized" }),
    account: f.text({
      label: "Account",
      translatable: false,
      description: "Salonized: the company id (from the widget code, for the widget) or the name before .salonized.com (for the services). Calendly: your name or link. Other: the full https address. Empty uses the Salonized account from Settings > Integrations.",
    }),
    mode: f.select(
      [
        { value: "widget", label: "Widget" },
        { value: "services", label: "Services" },
        { value: "link", label: "Button" },
      ],
      { label: "Show", default: "widget", description: "Services is the list of treatments with prices (Salonized). Button opens the booking page in a new tab." },
    ),
    fallbackLabel: f.text({ label: "Link text", default: "Book online", inline: false, description: "On the button, and on the link for visitors who do not load the widget." }),
    fallbackLink: f.link({ label: "Link", description: "Empty opens the booking page of the tool." }),
    height: f.responsive(
      f.group({
        v: f.number({ label: "Height", min: 10, max: 2000, default: 800 }),
        u: f.select(["px", "vh", "svh"].map((u) => ({ value: u, label: u })), { label: "Unit", default: "px" }),
      }),
      { label: "Height", group: "layout" },
    ),
    radius: f.select(radiusOptions.filter((r) => r !== "full"), { label: "Corners", default: "lg", group: "style" }),
    border: f.toggle({ label: "Border", default: true, group: "style" }),
  },
  render: ({ header: h, provider, account, mode, fallbackLabel, fallbackLink, height, radius, border }, ctx) => {
    const plan = bookingPlan(provider, { account, mode, accounts: ctx.metadata.booking ?? {} });
    const own = resolveLink(fallbackLink, ctx.metadata);
    const href = own ?? plan?.link ?? undefined;
    const label = fallbackLabel || plan?.name || "";
    const embeds = Boolean(plan?.frame || plan?.widget);
    const note = ctx.isEditing && mode !== "link" ? editorNote(plan, provider, mode) : null;
    const size = responsiveStyle({ minh: mapResponsive(height, ({ v, u }) => `${v}${u}`) });
    return (
      <>
        <SectionHeader value={h} ctx={ctx} />
        {note || embeds ? (
          <div className={cx("qb-booking-frame", size.className)} data-border={border || undefined} style={{ ...size.style, borderRadius: `var(--qb-radius-${radius})` }}>
            {note ? (
              <p className="qb-booking-note">
                <IconGlyph name="calendar" size="1.5em" />
                {note}
              </p>
            ) : (
              <Frame plan={plan!} title={textOf(h.title) || plan!.name} label={label} href={href} ctx={ctx} />
            )}
          </div>
        ) : href || ctx.isEditing ? (
          <p className="qb-booking-link" data-align={h.align}>
            <a className="qb-button" data-emphasis="primary" href={ctx.isEditing ? undefined : href} {...(own ? linkTarget(fallbackLink) : { target: "_blank", rel: "noopener noreferrer" })}>
              {label || "Book online"}
            </a>
          </p>
        ) : null}
      </>
    );
  },
});

export const bookingSections = [Booking];
