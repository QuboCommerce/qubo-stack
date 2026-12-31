import { resolveMedia, type MediaValue, type RenderMetadata } from "../core";
import { IconGlyph } from "./icons";

export type VideoSource = { src: string; type?: string; media?: string };

/** Offered in this order: the browser takes the first one it can play, and WebM is the smaller file. */
const formats = [
  { ext: /\.webm(\?|#|$)/i, type: "video/webm" },
  { ext: /\.(mp4|m4v)(\?|#|$)/i, type: "video/mp4" },
];
// Chrome refuses the QuickTime type yet plays most MOV files, so other formats go last and untyped.
const rank = (src: string) => {
  const i = formats.findIndex((f) => f.ext.test(src));
  return i < 0 ? formats.length : i;
};

/** `<source>` list for one video in up to two formats, with an optional pair for phones in front. */
export function videoSources(files: { wide: (MediaValue | null)[]; phone: (MediaValue | null)[] }, meta: RenderMetadata): VideoSource[] {
  const list = (values: (MediaValue | null)[], media?: string): VideoSource[] =>
    values
      .flatMap((v) => resolveMedia(v, meta)?.src ?? [])
      .sort((a, b) => rank(a) - rank(b))
      .map((src) => ({ src, type: formats[rank(src)]?.type, media }));
  return [...list(files.phone, "(max-width: 767px)"), ...list(files.wide)];
}

const words = {
  en: { play: "Play", pause: "Pause", mute: "Mute", unmute: "Unmute" },
  fr: { play: "Lire", pause: "Mettre en pause", mute: "Couper le son", unmute: "Activer le son" },
  nl: { play: "Afspelen", pause: "Pauzeren", mute: "Geluid uit", unmute: "Geluid aan" },
};

/**
 * Minimal controls: the picture is one play and pause button, plus a mute button
 * and a progress line. Bound by `runtime/video.ts`. Without scripts the file
 * itself is linked instead.
 */
export function VideoControls({ autoplay, src, muteSide, meta }: { autoplay: boolean; src: string; muteSide: "start" | "end"; meta: RenderMetadata }) {
  const lang = (meta.locale || meta.site?.locale || "en").slice(0, 2).toLowerCase();
  const w = words[lang as keyof typeof words] ?? words.en;
  return (
    <>
      <div className="qb-video-ui" data-state={autoplay ? "playing" : "paused"} data-muted={autoplay} data-mute-side={muteSide}>
        <button type="button" className="qb-video-toggle" aria-label={autoplay ? w.pause : w.play} data-play={w.play} data-pause={w.pause}>
          <span className="qb-video-glyph">
            <IconGlyph name="play" />
            <IconGlyph name="pause" />
          </span>
        </button>
        <button type="button" className="qb-video-mute qb-video-glyph" aria-label={autoplay ? w.unmute : w.mute} data-mute={w.mute} data-unmute={w.unmute}>
          <IconGlyph name="volume" />
          <IconGlyph name="volume-off" />
        </button>
        <span className="qb-video-progress" aria-hidden="true" />
      </div>
      {autoplay ? null : (
        <noscript>
          <a className="qb-video-toggle" href={src} aria-label={w.play}>
            <span className="qb-video-glyph">
              <IconGlyph name="play" />
            </span>
          </a>
        </noscript>
      )}
    </>
  );
}

/** Covers the frame until the video can play; `runtime/video.ts` marks the video ready. */
export function VideoLoader({ look, meta }: { look: "pulse" | "icon"; meta: RenderMetadata }) {
  const mark = meta.theme?.brand.mark?.url || meta.theme?.brand.logo?.url;
  return (
    <div className="qb-video-loader" data-look={look} aria-hidden="true">
      {look === "pulse" ? null : mark ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mark} alt="" />
      ) : (
        <IconGlyph name="play" size={48} />
      )}
    </div>
  );
}
