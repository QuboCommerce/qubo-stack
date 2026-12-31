"use client";

import type { AppIcon } from "@qubo/shared/app";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { QuickPick } from "@/components/media/quick-pick";
import { Button } from "@/components/ui/button";
import { iconField, readIcon } from "@/lib/app-form";

/** Picks the app icon from the library. Posts it as one hidden field; empty follows the brand mark. */
export function AppIconField({ site, siteId, icon, brandIcon }: { site: string; siteId: string; icon: AppIcon | null; brandIcon?: string }) {
  const t = useTranslations("settings.app");
  const field = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(icon);
  const [open, setOpen] = useState(false);

  const change = (next: AppIcon | null) => {
    setValue(next);
    field.current!.value = iconField(next);
    // The save bar and the preview listen to the form.
    field.current!.dispatchEvent(new Event("input", { bubbles: true }));
  };

  useEffect(() => {
    const form = field.current?.form;
    // A form reset leaves hidden fields as they are.
    const onReset = () => {
      field.current!.value = iconField(icon);
      setValue(readIcon(iconField(icon)));
    };
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, [icon]);

  const src = value?.url ?? brandIcon;
  return (
    <div className="flex items-center gap-4">
      <input ref={field} type="hidden" name="icon" defaultValue={iconField(icon)} />
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border bg-muted text-center text-[11px] text-muted-foreground">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" className="size-full object-contain" /> : t("noIcon")}
      </span>
      <div className="min-w-0 space-y-2">
        <p className="text-[13px] text-muted-foreground">{value ? t("ownIcon") : brandIcon ? t("brandIcon") : t("noBrandIcon")}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
            {t("chooseIcon")}
          </Button>
          {value && (
            <Button type="button" variant="ghost" size="sm" onClick={() => change(null)}>
              {t("useBrandIcon")}
            </Button>
          )}
        </div>
      </div>
      <div data-form-ignore>
        <QuickPick
          open={open}
          onOpenChange={setOpen}
          site={site}
          siteId={siteId}
          kind="image"
          title={t("chooseIcon")}
          onPick={([item]) => item && change({ assetId: item.id, url: item.url, ...(item.width && item.height ? { width: item.width, height: item.height } : {}) })}
        />
      </div>
    </div>
  );
}
