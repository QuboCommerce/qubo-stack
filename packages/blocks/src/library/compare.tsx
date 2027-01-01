"use client";
import { imgSource } from "../core/image";

import { useState, type CSSProperties } from "react";

/** Before/after slider — the only interactive bit that needs client JS. */
export function CompareSlider({
  before,
  after,
  className,
  style,
}: {
  before: { src: string; alt: string };
  after: { src: string; alt: string };
  className?: string;
  style?: CSSProperties;
}) {
  const [pos, setPos] = useState(50);
  return (
    <div className={className ? `qb-compare ${className}` : "qb-compare"} style={{ ...style, "--qb-pos": `${pos}%` } as CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgSource(after.src, "100vw")} alt={after.alt} />
      <div className="qb-compare-before">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img {...imgSource(before.src, "100vw")} alt={before.alt} />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label="Compare before and after"
        className="qb-compare-range"
      />
    </div>
  );
}
