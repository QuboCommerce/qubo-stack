"use client";

import { INTRO_MAX_LINKS, introBrandExits, introContentEnters, introEnds, introPages, introStaged, type BrandAsset, type Intro } from "@qubo/stylekit";
import { ArrowUp, Film, ImagePlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { QuickPick, Thumb } from "@/components/media/quick-pick";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { LinkField } from "../link-field";
import { Field, SliderField } from "./controls";
import { AddButton, DurationField } from "./design-controls";

type Set = (patch: Partial<Intro>, key?: string) => void;
type Slot = keyof Intro["media"];

const slots: Slot[] = ["video", "videoAlt", "videoMobile", "videoMobileAlt", "poster"];
const times = (v: number) => `×${v.toFixed(2)}`;

/** Everything that turns the plain cover into a staged intro: media, links, how it ends, the stages and the page entrance. */
export function IntroStages({ value: i, set, site }: { value: Intro; set: Set; site: { slug: string; id: string } }) {
  const tr = useTranslations("studio.theme.transitions.intro");
  const setStages = (patch: Partial<Intro["stages"]>, key?: string) => set({ stages: { ...i.stages, ...patch } }, key);
  return (
    <>
      <IntroMedia value={i.media} onChange={(media) => set({ media })} site={site} />
      <IntroLinks value={i.links} onChange={(links, key) => set({ links }, key)} />
      <Field label={tr("endOn")} hint={tr("endOnHint")}>
        <ToggleGroup
          type="multiple"
          variant="outline"
          size="sm"
          value={i.endOn}
          onValueChange={(v) => v.length && set({ endOn: introEnds.filter((x) => v.includes(x)) })}
          className="w-full"
        >
          {introEnds.map((x) => <ToggleGroupItem key={x} value={x} className="flex-1 text-xs">{tr(`ends.${x}`)}</ToggleGroupItem>)}
        </ToggleGroup>
      </Field>
      {introStaged(i) && <DurationField label={tr("cover")} hint={tr("coverHint")} value={i.stages.coverMs} max={5000} onChange={(coverMs) => setStages({ coverMs }, "intro-cover")} />}
      <SliderField label={tr("brandFrom")} value={i.stages.brandFrom} min={0.25} max={4} step={0.05} format={times} onChange={(brandFrom) => setStages({ brandFrom }, "intro-from")} />
      <SliderField label={tr("brandTo")} value={i.stages.brandTo} min={0.25} max={4} step={0.05} format={times} onChange={(brandTo) => setStages({ brandTo }, "intro-to")} />
      <Field label={tr("brandExit")}>
        <ToggleGroup type="single" variant="outline" size="sm" value={i.stages.brandExit} onValueChange={(v) => v && setStages({ brandExit: v as Intro["stages"]["brandExit"] })} className="w-full">
          {introBrandExits.map((x) => <ToggleGroupItem key={x} value={x} className="flex-1 text-xs">{tr(`brandExits.${x}`)}</ToggleGroupItem>)}
        </ToggleGroup>
      </Field>
      {i.stages.brandExit !== "none" && (
        <DurationField label={tr("brandExitMs")} value={i.stages.brandExitMs} max={5000} onChange={(brandExitMs) => setStages({ brandExitMs }, "intro-brand-exit")} />
      )}
      <Field label={tr("contentEnter")}>
        <ToggleGroup type="single" variant="outline" size="sm" value={i.contentEnter} onValueChange={(v) => v && set({ contentEnter: v as Intro["contentEnter"] })} className="w-full">
          {introContentEnters.map((x) => <ToggleGroupItem key={x} value={x} className="flex-1 text-xs">{tr(`contentEnters.${x}`)}</ToggleGroupItem>)}
        </ToggleGroup>
      </Field>
      <Field label={tr("pages")}>
        <ToggleGroup type="single" variant="outline" size="sm" value={i.pages} onValueChange={(v) => v && set({ pages: v as Intro["pages"] })} className="w-full">
          {introPages.map((x) => <ToggleGroupItem key={x} value={x} className="flex-1 text-xs">{tr(`pagesOptions.${x}`)}</ToggleGroupItem>)}
        </ToggleGroup>
      </Field>
    </>
  );
}

function IntroMedia({ value, onChange, site }: { value: Intro["media"]; onChange: (v: Intro["media"]) => void; site: { slug: string; id: string } }) {
  const tr = useTranslations("studio.theme.transitions.intro");
  const tm = useTranslations("studio.mediaField");
  const [picking, setPicking] = useState<Slot | null>(null);
  return (
    <Field label={tr("media")} hint={tr("mediaHint")}>
      <div className="divide-y rounded-md border">
        {slots.map((slot) => {
          const asset = value[slot];
          const kind = slot === "poster" ? "image" : "video";
          const file = asset?.url?.split("/").pop() ?? "";
          return (
            <div key={slot} className="flex items-center gap-2 p-1.5">
              <button type="button" onClick={() => setPicking(slot)} aria-label={`${tr(`slots.${slot}`)}: ${asset?.url ? tm("replace") : tm("choose", { accept: kind })}`} className="flex min-w-0 flex-1 items-center gap-2 rounded text-left text-xs hover:bg-accent/40">
                <span className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-muted text-muted-foreground">
                  {!asset?.url ? <ImagePlus className="size-4" /> : kind === "video" ? <Film className="size-4" /> : <Thumb item={{ kind, url: asset.url, alt: asset.alt, filename: file }} className="object-cover" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{tr(`slots.${slot}`)}</span>
                  {file && <span className="block truncate text-[11px] text-muted-foreground">{file}</span>}
                </span>
              </button>
              {asset && (
                <Button type="button" size="icon" variant="ghost" className="size-7" onClick={() => onChange({ ...value, [slot]: null })} aria-label={`${tr(`slots.${slot}`)}: ${tm("remove")}`}>
                  <X className="size-3.5" />
                </Button>
              )}
            </div>
          );
        })}
      </div>
      <QuickPick
        open={picking !== null}
        onOpenChange={(o) => !o && setPicking(null)}
        site={site.slug}
        siteId={site.id}
        kind={picking === "poster" ? "image" : "video"}
        lens="design"
        title={picking ? tr(`slots.${picking}`) : undefined}
        onPick={([item]) => {
          if (!item || !picking) return;
          const asset: BrandAsset = { assetId: item.id, url: item.url, alt: item.alt, ...(item.width && item.height ? { width: item.width, height: item.height } : {}) };
          onChange({ ...value, [picking]: asset });
          setPicking(null);
        }}
      />
    </Field>
  );
}

function IntroLinks({ value, onChange }: { value: Intro["links"]; onChange: (v: Intro["links"], key?: string) => void }) {
  const tr = useTranslations("studio.theme.transitions.intro");
  return (
    <Field label={tr("links")} hint={tr("linksHint")}>
      <div className="space-y-2">
        {value.map((l, n) => {
          const name = l.label || tr("linkNumber", { number: n + 1 });
          return (
            <div key={n} className="space-y-2 rounded-md border p-2">
              <div className="flex items-center gap-1">
                <Input
                  className="h-8 text-xs"
                  value={l.label}
                  aria-label={tr("linkLabel")}
                  placeholder={tr("linkLabel")}
                  onChange={(e) => onChange(value.map((x, k) => (k === n ? { ...x, label: e.target.value } : x)), `intro-link-${n}`)}
                />
                <Button type="button" size="icon" variant="ghost" className="size-7" disabled={n === 0} onClick={() => onChange([...value.slice(0, n - 1), l, value[n - 1]!, ...value.slice(n + 1)])} aria-label={tr("linkUp", { name })}>
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="size-7" onClick={() => onChange(value.filter((_, k) => k !== n))} aria-label={tr("linkRemove", { name })}>
                  <X className="size-3.5" />
                </Button>
              </div>
              <LinkField id={`intro-link-${n}`} label={tr("linkTarget")} value={l.link} onChange={(link) => onChange(value.map((x, k) => (k === n ? { ...x, link } : x)), `intro-link-${n}`)} />
            </div>
          );
        })}
        {value.length < INTRO_MAX_LINKS && <AddButton label={tr("linkAdd")} onClick={() => onChange([...value, { label: "", link: { kind: "url", value: "" } }])} />}
      </div>
    </Field>
  );
}
