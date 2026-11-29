"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ClipboardPaste, Loader2, Plus, Search, X } from "lucide-react";
import { searchProductRefs, type ProductRef } from "@/app/collection-actions";
import { ProductThumb } from "@/components/products/product-thumb";
import { TextArea, control } from "@/components/settings/controls";
import { Button } from "@/components/ui/button";
import { cn } from "@qubo/shared/utils";

/** A pasted reference has no product row until the save resolves it. */
type Target = Omit<ProductRef, "id"> & { id: string | null };

function useDebounced<T>(value: T, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

const key = (ref: string) => ref.trim().toUpperCase();

/**
 * Discount code product targets: search by name or reference, or paste a list.
 * Submits `products` as references, one per line, like the old textarea did.
 */
export function ProductRefPicker({ site, name, initial }: { site: string; name: string; initial: ProductRef[] }) {
  const t = useTranslations("promotions.codes.picker");
  const [picks, setPicks] = useState<Target[]>(initial);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductRef[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const debounced = useDebounced(query.trim(), 250);
  const hidden = useRef<HTMLInputElement>(null);
  const touched = useRef(false);
  const picked = new Set(picks.map((p) => key(p.ref)));

  useEffect(() => {
    if (!debounced) {
      setResults(null);
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    searchProductRefs(site, debounced)
      .then((r) => live && setResults(r))
      .catch(() => live && setResults([]))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [debounced, site]);

  // Hidden inputs fire no events: tell the save bar the selection changed.
  useEffect(() => {
    if (!touched.current) return;
    hidden.current?.dispatchEvent(new Event("change", { bubbles: true }));
  }, [picks]);

  // Discard resets the form: put the saved selection back.
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form) return;
    const reset = () => {
      touched.current = false;
      setPicks(initial);
      setQuery("");
      setPasted("");
      setPasting(false);
    };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [initial]);

  const update = (fn: (all: Target[]) => Target[]) => {
    touched.current = true;
    setPicks(fn);
  };

  const add = (p: ProductRef) => update((all) => (all.some((x) => key(x.ref) === key(p.ref)) ? all : [...all, p]));

  const mergePasted = () => {
    const refs = pasted.split(/[\s,;]+/).map((r) => r.trim()).filter(Boolean);
    if (refs.length) {
      update((all) => {
        const seen = new Set(all.map((p) => key(p.ref)));
        const next = [...all];
        for (const ref of refs) {
          if (seen.has(key(ref))) continue;
          seen.add(key(ref));
          next.push({ id: null, name: "", ref, image: null });
        }
        return next;
      });
    }
    setPasted("");
    setPasting(false);
  };

  return (
    <div className="space-y-3">
      <input ref={hidden} type="hidden" name={name} value={picks.map((p) => p.ref).join("\n")} />

      {/* Searching is not an edit of the code: keep it from marking the form dirty. */}
      <div className="relative" data-form-ignore>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          placeholder={t("placeholder")}
          aria-label={t("placeholder")}
          className={cn(control, "h-9 pl-9")}
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label={t("searching")} />}
      </div>

      {results && (
        <div className="max-h-72 overflow-y-auto rounded-lg border">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13px] text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y">
              {results.map((p) => {
                const added = picked.has(key(p.ref));
                return (
                  <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                    <ProductLine product={p} />
                    <Button
                      type="button"
                      size="xs"
                      variant={added ? "ghost" : "outline"}
                      onClick={() => (added ? update((all) => all.filter((x) => key(x.ref) !== key(p.ref))) : add(p))}
                      aria-pressed={added}
                    >
                      {added ? <Check /> : <Plus />} {added ? t("added") : t("add")}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {picks.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-[13px] text-muted-foreground">{t("none")}</p>
      ) : (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{t("count", { count: picks.length })}</p>
          <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border">
            {picks.map((p) => (
              <li key={key(p.ref)} className="flex items-center gap-3 px-3 py-2">
                <ProductLine product={p} />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0 text-muted-foreground"
                  onClick={() => update((all) => all.filter((x) => key(x.ref) !== key(p.ref)))}
                  aria-label={t("remove", { ref: p.ref })}
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {pasting ? (
        <div className="space-y-2" data-form-ignore>
          <TextArea
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder={"A77006\nWTAG716"}
            aria-label={t("paste")}
            className="font-mono text-xs"
            autoFocus
          />
          <p className="text-xs text-muted-foreground">{t("pasteHint")}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={mergePasted} disabled={!pasted.trim()}>
              <Plus /> {t("pasteAdd")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => (setPasted(""), setPasting(false))}>
              {t("pasteCancel")}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" size="sm" variant="ghost" className="-ml-2 text-muted-foreground" onClick={() => setPasting(true)}>
          <ClipboardPaste /> {t("paste")}
        </Button>
      )}
    </div>
  );
}

function ProductLine({ product }: { product: Target }) {
  return (
    <>
      <div className="size-10 shrink-0 overflow-hidden rounded-md border bg-white">
        <ProductThumb src={product.image} alt={product.name} />
      </div>
      <div className="min-w-0 flex-1">
        {product.name ? <p className="truncate text-[13px] font-medium">{product.name}</p> : null}
        <p className={cn("truncate font-mono", product.name ? "text-xs text-muted-foreground" : "text-[13px]")}>{product.ref}</p>
      </div>
    </>
  );
}
