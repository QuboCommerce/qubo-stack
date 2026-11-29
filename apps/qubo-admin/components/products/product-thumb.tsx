"use client";

import { useCallback, useState } from "react";
import { ImageOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@qubo/shared/utils";
import { mediaVariantUrl } from "@qubo/storage";

/**
 * Product image with a quiet placeholder when there is no URL or the file fails
 * to load. The ref check catches images that failed before hydration, when
 * React's onError never fires.
 */
export function ProductThumb({ src, alt = "", label = false, className }: { src: string | null | undefined; alt?: string; label?: boolean; className?: string }) {
  const t = useTranslations("products.thumb");
  const [failed, setFailed] = useState<string | null>(null);
  const check = useCallback((el: HTMLImageElement | null) => {
    if (el && src && el.complete && el.naturalWidth === 0) setFailed(src);
  }, [src]);

  if (!src || failed === src) {
    return (
      <div className={cn("flex size-full flex-col items-center justify-center gap-1.5 rounded-[inherit] bg-muted/50 text-muted-foreground/70", className)} role="img" aria-label={alt || t("noImage")}>
        <ImageOff className={label ? "size-6" : "size-4"} strokeWidth={1.5} />
        {label && <span className="text-[11px] font-medium">{t("noImage")}</span>}
      </div>
    );
  }
  // Library images come as a small resized WebP; the original is only for the media viewer.
  const small = mediaVariantUrl(src, 160);
  const srcSet = small ? `${small} 160w, ${mediaVariantUrl(src, 320)} 320w, ${mediaVariantUrl(src, 640)} 640w` : undefined;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={check} src={mediaVariantUrl(src, 320) ?? src} srcSet={srcSet} sizes={srcSet ? (label ? "240px" : "80px") : undefined} alt={alt} loading="lazy" onError={() => setFailed(src)} className={cn("size-full object-contain", className)} />
  );
}
