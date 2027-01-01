"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * A canvas of a TV's exact size, drawn smaller or larger to fit the room there
 * is. The page inside keeps its real width and height, so breakpoints and
 * vw/vh units resolve the way they do on the TV. Without a size it is inert:
 * the elements stay the same so the canvas iframe is never remounted.
 */
export function TvStage({ size, children }: { size: { width: number; height: number } | null; children: React.ReactNode }) {
  const room = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const { width, height } = size ?? { width: 0, height: 0 };
  useLayoutEffect(() => {
    const el = room.current;
    if (!el || !width) return;
    const fit = () => setScale(Math.min(el.clientWidth / width, el.clientHeight / height));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);
  return (
    <div ref={room} className="relative h-full w-full">
      <div
        className={size ? "absolute left-1/2 top-1/2 overflow-hidden bg-background ring-1 ring-border" : "h-full w-full"}
        style={size ? { width, height, transform: `translate(-50%, -50%) scale(${scale})` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}
