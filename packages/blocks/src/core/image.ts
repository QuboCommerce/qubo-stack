import { mediaVariantUrl, VARIANT_WIDTHS } from "@qubo/storage";

export type ImgSource = { src: string; srcSet?: string; sizes?: string };

/**
 * `src`/`srcSet`/`sizes` for a library image, so the browser fetches a resized
 * WebP close to the width it draws instead of the original upload. `sizes` is
 * the CSS width the image takes (`"(min-width: 768px) 25vw, 50vw"`). `width`
 * is the original's width when known: larger variants would be the same file.
 * Anything that isn't a library raster (SVG, external URL) passes through.
 */
export function imgSource(src: string, sizes: string, width?: number): ImgSource {
  const fallback = mediaVariantUrl(src, 800);
  if (!fallback) return { src };
  const cap = width && width > 0 ? width : Infinity;
  const widths = VARIANT_WIDTHS.filter((w, i) => w <= cap || (i > 0 && VARIANT_WIDTHS[i - 1]! < cap));
  return {
    src: mediaVariantUrl(src, Math.min(800, widths[widths.length - 1] ?? 800)) ?? src,
    srcSet: widths.map((w) => `${mediaVariantUrl(src, w)} ${w}w`).join(", "),
    sizes,
  };
}
