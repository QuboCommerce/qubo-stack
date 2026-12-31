"use client";

import { InstallSheet, ThemeRoot } from "@qubo/blocks";
import { publicApp, type AppSettings } from "@qubo/shared/app";
import { appIconSource } from "@qubo/storage";
import { contrastRatio, parseColor, viewportHex, type Theme } from "@qubo/stylekit";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Select } from "@/components/settings/controls";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { appFromForm } from "@/lib/app-form";

const views = ["home", "splash", "sheet"] as const;
const ways = ["iphone", "ipad", "ios-browser", "prompt", "menu", "mac", "open-safari", "open-chrome", "unsupported"] as const;
const WIDTH = 375;
const HEIGHT = 740;
const ICON_MIN = 512;

type Picture = { url: string; size: number; square: boolean; opaque: boolean };

/** What the icon maker needs to know about a picture: its size, and whether it already fills a square. */
function measure(url: string): Promise<Picture | null> {
  return new Promise((done) => {
    const img = new Image();
    img.onerror = () => done(null);
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      let opaque = false;
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 32;
        const g = c.getContext("2d")!;
        g.drawImage(img, 0, 0, 32, 32);
        opaque = g.getImageData(0, 0, 32, 32).data.every((v, i) => i % 4 !== 3 || v === 255);
      } catch {
        // An image from another site cannot be read.
      }
      done({ url, size: Math.min(w, h), square: Math.abs(w - h) <= 1, opaque });
    };
    img.src = url;
  });
}

/** The installed app on a phone, following the unsaved form around it, with what is still missing. */
export function AppPreview({ theme, settings, locales, siteName, brandIcon, pages, https }: {
  theme: Theme;
  settings: AppSettings;
  locales: { locale: string; name: string }[];
  siteName: string;
  brandIcon?: string;
  /** Ids of the published pages. */
  pages: string[];
  https: boolean;
}) {
  const t = useTranslations("settings.app.preview");
  const box = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  // The frame loads before React listens when it is part of the server's HTML.
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState(settings);
  const [view, setView] = useState<(typeof views)[number]>("home");
  const [way, setWay] = useState<(typeof ways)[number]>("iphone");
  const [locale, setLocale] = useState(locales[0]!.locale);
  const [picture, setPicture] = useState<Picture | null>(null);

  const key = locales.map((l) => l.locale).join(",");
  useEffect(() => {
    setMounted(true);
    const form = box.current?.closest("form");
    if (!form) return;
    const read = () => setDraft(appFromForm(new FormData(form), key.split(","), settings));
    // Fields only hold their old values again after the reset event.
    const onReset = () => setTimeout(read);
    form.addEventListener("input", read);
    form.addEventListener("reset", onReset);
    return () => {
      form.removeEventListener("input", read);
      form.removeEventListener("reset", onReset);
    };
  }, [settings, key]);

  const image = draft.icon?.url ?? brandIcon;
  useEffect(() => {
    let current = true;
    setPicture(null);
    if (image) void measure(image).then((p) => current && setPicture(p));
    return () => {
      current = false;
    };
  }, [image]);

  const app = publicApp({ ...draft, enabled: true }, { locale, siteName, paths: new Map() })!;
  const color = viewportHex(theme);
  const ink = contrastRatio(parseColor("#ffffff")!, parseColor(color)!) > 4.5 ? "#ffffff" : "#111111";
  const icon = (size: number) => (
    <span style={{ width: size, height: size, borderRadius: "22.5%", background: color, color: ink, display: "grid", placeItems: "center", overflow: "hidden", fontSize: size / 2 }}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" style={{ width: picture?.square && picture.opaque ? "100%" : "72%", height: picture?.square && picture.opaque ? "100%" : "72%", objectFit: "contain" }} />
      ) : (
        app.shortName.slice(0, 1)
      )}
    </span>
  );

  const vector = !!image && /\.svg($|[?#])/i.test(image);
  const checks = [
    { ok: !!image && !!appIconSource(image) && (vector || (picture?.size ?? ICON_MIN) >= ICON_MIN), good: t("iconOk"), bad: !image ? t("iconMissing") : appIconSource(image) ? t("iconSmall", { size: ICON_MIN }) : t("iconElsewhere") },
    { ok: pages.includes(draft.startPage), good: t("startOk"), bad: draft.startPage ? t("startUnpublished") : t("startMissing") },
    { ok: https, good: t("httpsOk"), bad: t("httpsMissing") },
  ];

  return (
    <div className="grid gap-5 px-3 xs:px-0 sm:grid-cols-[auto_minmax(0,1fr)]" data-form-ignore>
      <div className="space-y-3">
        <ToggleGroup type="single" size="sm" variant="outline" value={view} onValueChange={(v) => v && setView(v as typeof view)} aria-label={t("show")}>
          {views.map((v) => (
            <ToggleGroupItem key={v} value={v}>
              {t(v)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div ref={box} className="w-fit overflow-hidden rounded-[2.25rem] border-8 border-neutral-900 bg-muted" style={{ boxSizing: "content-box", width: WIDTH * 0.75, height: HEIGHT * 0.75 }}>
          {mounted && (
            <iframe
              title={t("title")}
              srcDoc="<!doctype html><html data-qb-actions='install-app copy'><body style='margin:0'></body></html>"
              onLoad={(e) => setBody(e.currentTarget.contentDocument?.body ?? null)}
              tabIndex={-1}
              className="block border-0"
              style={{ width: WIDTH, height: HEIGHT, transform: "scale(0.75)", transformOrigin: "0 0" }}
            />
          )}
        </div>
      </div>
      <div className="min-w-0 space-y-4 sm:pt-11">
        <ul className="space-y-2.5 text-[13px]">
          {checks.map((c) => (
            <li key={c.good} className="flex items-start gap-2">
              {c.ok ? <CheckCircle2 aria-label={t("done")} className="mt-px size-4 shrink-0 text-success" /> : <AlertTriangle aria-label={t("todo")} className="mt-px size-4 shrink-0 text-warning" />}
              <span>{c.ok ? c.good : c.bad}</span>
            </li>
          ))}
        </ul>
        {view === "sheet" && (
          <div className="grid max-w-xs gap-2">
            <Select value={way} onChange={(e) => setWay(e.target.value as typeof way)} aria-label={t("browser")}>
              {ways.map((w) => (
                <option key={w} value={w}>
                  {t(`ways.${w}`)}
                </option>
              ))}
            </Select>
            {locales.length > 1 && (
              <Select value={locale} onChange={(e) => setLocale(e.target.value)} aria-label={t("language")}>
                {locales.map((l) => (
                  <option key={l.locale} value={l.locale}>
                    {l.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}
      </div>
      {body &&
        createPortal(
          view === "sheet" ? (
            <div inert lang={locale}>
              <ThemeRoot theme={theme}>
                <div style={{ minHeight: "100vh" }} />
                <InstallSheet key={way} app={{ name: app.name, shortName: app.shortName, icon: image, texts: app.texts }} metadata={{ locale: locale.slice(0, 2) }} scheme={theme.defaultScheme} preview={way} />
              </ThemeRoot>
            </div>
          ) : (
            <div inert style={{ height: "100vh", boxSizing: "border-box", fontFamily: "system-ui, sans-serif", ...(view === "splash" ? { background: color, color: ink, display: "grid", placeContent: "center", justifyItems: "center", gap: 20, fontSize: 20 } : { background: "linear-gradient(160deg, #8fa3b8, #4b5a70)", color: "#fff", padding: "72px 24px", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "28px 16px", alignContent: "start", justifyItems: "center", fontSize: 12 }) }}>
              {view === "splash" ? (
                <>
                  {icon(120)}
                  <span>{app.name}</span>
                </>
              ) : (
                Array.from({ length: 12 }, (_, i) =>
                  i === 5 ? (
                    <span key={i} style={{ display: "grid", justifyItems: "center", gap: 6, width: 78 }}>
                      {icon(62)}
                      <span style={{ maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{app.shortName}</span>
                    </span>
                  ) : (
                    <span key={i} style={{ width: 62, height: 62, borderRadius: "22.5%", background: "rgb(255 255 255 / 0.22)" }} />
                  ),
                )
              )}
            </div>
          ),
          body,
        )}
    </div>
  );
}
