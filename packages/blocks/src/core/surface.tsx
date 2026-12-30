import type { Theme } from "@qubo/stylekit";

/**
 * The layers of a surface preset, as direct children of the box they paint.
 * The box needs a stacking context of its own: `.qb-section` has one, any
 * other box takes `data-surface-host`. Renders nothing for an unknown preset.
 */
export function SurfaceLayers({ theme, surface }: { theme: Theme | undefined; surface: string | undefined }) {
  const preset = surface ? theme?.surfaces.presets.find((s) => s.id === surface) : undefined;
  if (!preset) return null;
  return preset.layers.map((l, i) => (
    <div
      key={i}
      className="qb-surface-layer"
      data-surface={preset.id}
      data-layer={i}
      data-attach={l.kind === "radial" && l.attach === "viewport" ? "viewport" : undefined}
      aria-hidden="true"
    />
  ));
}
