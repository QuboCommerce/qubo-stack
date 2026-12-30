import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const TIMEOUT_MS = 30_000;

/** `duration` is in whole seconds, at least 1. */
export type VideoMeta = { width: number; height: number; duration: number | null };
export type VideoProbe = VideoMeta & { poster: Uint8Array | null };

/** Reads `ffprobe -of json` output; null when it holds no video stream. */
export function parseProbe(json: string): VideoMeta | null {
  type Probe = { streams?: { width?: number; height?: number; side_data_list?: { rotation?: number }[] }[]; format?: { duration?: string } };
  let probe: Probe;
  try {
    probe = JSON.parse(json) as Probe;
  } catch {
    return null;
  }
  const s = probe.streams?.[0];
  if (!s?.width || !s.height) return null;
  const turned = Math.abs(s.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0) % 180 === 90;
  const seconds = Number(probe.format?.duration);
  return {
    width: turned ? s.height : s.width,
    height: turned ? s.width : s.height,
    duration: seconds > 0 ? Math.max(1, Math.round(seconds)) : null,
  };
}

/** Only success is remembered, so ffmpeg installed later is picked up without a restart. */
const found = new Set<string>();
async function installed(bin: string) {
  if (found.has(bin)) return true;
  const ok = await run(bin, ["-version"], { timeout: TIMEOUT_MS }).then(
    () => true,
    () => false,
  );
  if (ok) found.add(bin);
  return ok;
}

/** Size, duration and a poster frame (JPEG). Null when ffmpeg isn't installed or can't read the file; the upload goes on without them. */
export async function probeVideo(bytes: Uint8Array, ext: string, bins = { ffmpeg: "ffmpeg", ffprobe: "ffprobe" }): Promise<VideoProbe | null> {
  if (!(await installed(bins.ffprobe)) || !(await installed(bins.ffmpeg))) return null;
  let dir: string | null = null;
  try {
    dir = await mkdtemp(join(tmpdir(), "qubo-video-"));
    // A file, not a pipe: many MP4s keep their index at the end, which needs seeking.
    const input = join(dir, `in.${ext}`);
    const output = join(dir, "poster.jpg");
    await writeFile(input, bytes);
    const probed = await run(
      bins.ffprobe,
      ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:stream_side_data=rotation:format=duration", "-of", "json", input],
      { timeout: TIMEOUT_MS },
    );
    const meta = parseProbe(probed.stdout);
    if (!meta) return null;
    // A second in, since many videos open on black.
    const at = meta.duration && meta.duration > 2 ? "1" : "0";
    const poster = await run(bins.ffmpeg, ["-v", "error", "-ss", at, "-i", input, "-frames:v", "1", "-vf", "scale=min(1920\\,iw):-2", "-q:v", "3", output], { timeout: TIMEOUT_MS }).then(
      async () => new Uint8Array(await readFile(output)),
      () => null,
    );
    return { ...meta, poster };
  } catch (e) {
    console.warn("[media] could not read video details", e);
    return null;
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
