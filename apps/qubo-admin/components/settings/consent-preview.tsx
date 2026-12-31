"use client";

import { ConsentBanner, consentGate, ThemeRoot } from "@qubo/blocks";
import { publicConsent, type ConsentSettings } from "@qubo/shared/consent";
import type { Theme } from "@qubo/stylekit";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Select } from "@/components/settings/controls";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { consentFromForm } from "@/lib/consent-form";

const views = ["banner", "choices", "placeholder"] as const;
const widths = { phone: 375, computer: 1200 } as const;
const HEIGHT = 720;

/**
 * The banner as visitors see it, in the site's theme, following the unsaved
 * form around it. It lives in a frame so that its own width decides the layout
 * and the theme's CSS stays out of the admin.
 */
export function ConsentPreview({ theme, settings, locales }: { theme: Theme; settings: ConsentSettings; locales: { locale: string; name: string }[] }) {
  const t = useTranslations("settings.privacy.preview");
  const box = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  // The frame loads before React listens when it is part of the server's HTML.
  const [mounted, setMounted] = useState(false);
  const [room, setRoom] = useState(0);
  const [draft, setDraft] = useState(settings);
  const [view, setView] = useState<(typeof views)[number]>("banner");
  const [device, setDevice] = useState<keyof typeof widths>("computer");
  const [locale, setLocale] = useState(locales[0]!.locale);

  const key = locales.map((l) => l.locale).join(",");
  useEffect(() => {
    setMounted(true);
    const form = box.current?.closest("form");
    if (!form) return;
    const read = () => setDraft(consentFromForm(new FormData(form), key.split(","), settings));
    // Fields only hold their old values again after the reset event.
    const onReset = () => setTimeout(read);
    form.addEventListener("input", read);
    form.addEventListener("reset", onReset);
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("reset", onReset);
    };
  }, [settings, key]);

  useEffect(() => {
    if (!box.current) return;
    const size = new ResizeObserver(([e]) => setRoom(e!.contentRect.width));
    size.observe(box.current);
    return () => size.disconnect();
  }, []);

  const consent = publicConsent({ ...draft, enabled: true }, locale)!;
  const metadata = { consent, locale: locale.slice(0, 2) };
  const width = widths[device];
  const scale = room ? Math.min(1, room / width) : 1;

  return (
    <div className="space-y-3" data-form-ignore>
      <div className="flex flex-wrap items-center gap-2 px-3 xs:px-0">
        <ToggleGroup type="single" size="sm" variant="outline" value={view} onValueChange={(v) => v && setView(v as typeof view)} aria-label={t("show")}>
          {views.map((v) => (
            <ToggleGroupItem key={v} value={v}>
              {t(v)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ToggleGroup type="single" size="sm" variant="outline" value={device} onValueChange={(v) => v && setDevice(v as typeof device)} aria-label={t("device")}>
          {(["computer", "phone"] as const).map((d) => (
            <ToggleGroupItem key={d} value={d}>
              {t(d)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {locales.length > 1 && (
          <Select value={locale} onChange={(e) => setLocale(e.target.value)} aria-label={t("language")} className="h-8 w-auto text-[13px]">
            {locales.map((l) => (
              <option key={l.locale} value={l.locale}>
                {l.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div ref={box} className="overflow-hidden rounded-lg border bg-muted" style={{ height: HEIGHT * scale }}>
        {mounted && (
          <iframe
            title={t("title")}
            srcDoc="<!doctype html><html><body style='margin:0'></body></html>"
            onLoad={(e) => setBody(e.currentTarget.contentDocument?.body ?? null)}
            tabIndex={-1}
            className="mx-auto block border-0"
            style={{ width, height: HEIGHT, transform: `scale(${scale})`, transformOrigin: "0 0", marginInlineStart: Math.max(0, (room - width * scale) / 2) }}
          />
        )}
      </div>
      {body &&
        createPortal(
          <div inert lang={locale}>
            <ThemeRoot theme={theme}>
              <div style={{ minHeight: "100vh", padding: "2rem", display: "grid", placeContent: view === "placeholder" ? "center stretch" : "start stretch", gap: "1rem", boxSizing: "border-box" }}>
                {view === "placeholder"
                  ? consentGate(
                      { id: "", isEditing: false, metadata },
                      { category: "marketing", link: { href: "#", label: "YouTube" }, style: { aspectRatio: "16/9", maxWidth: "48rem", marginInline: "auto", borderRadius: "var(--qb-radius-lg)" } },
                      () => null,
                    )
                  : [40, 90, 75, 85].map((w, i) => (
                      <span key={i} style={{ width: `${w}%`, height: i ? "1rem" : "2.5rem", borderRadius: "var(--qb-radius-sm)", background: "color-mix(in oklab, var(--qb-text) 10%, transparent)" }} />
                    ))}
              </div>
              {view !== "placeholder" && <ConsentBanner consent={consent} metadata={metadata} scheme={theme.defaultScheme} open={view} />}
            </ThemeRoot>
          </div>,
          body,
        )}
    </div>
  );
}
