"use client";

import { useEffect, useRef, useState } from "react";
import { STAGE } from "@/lib/screen-route";

const POLL_MS = 30_000;
/** Prices and lists on a page can change without a publish, so what plays is loaded again now and then. */
const REFRESH_MS = 60 * 60_000;
/** A version that has not loaded by then is asked for again. */
const LOAD_MS = 60_000;
const IDLE_MS = 3000;
const FADE_MS = 500;

type State = { orientation: keyof typeof STAGE; version: string | null };
type Frame = { key: number; orientation: State["orientation"]; ready: boolean };

/**
 * Plays the stage in a frame of exactly 1920 x 1080 (or 1080 x 1920) and scales
 * that to the TV: inside the frame, breakpoints and viewport units see the
 * stage, not the TV. A new version loads behind the current one and fades in,
 * and anything that goes wrong (network, server) leaves the current one playing.
 */
export function ScreenPlayer({ stage, poll, preview, initial, background, text }: { stage: string; poll: string; preview: boolean; initial: State; background: string; text: { title: string; body: string } }) {
  const [frames, setFrames] = useState<Frame[]>([]);
  const [configured, setConfigured] = useState(initial.version !== null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [idle, setIdle] = useState(false);
  const playing = useRef<{ version: string | null; since: number }>({ version: null, since: 0 });
  const loading = useRef<{ key: number; since: number } | null>(null);
  const nextKey = useRef(0);

  useEffect(() => {
    let stopped = false;
    const apply = (s: State) => {
      setConfigured(s.version !== null);
      if (s.version === null) {
        playing.current = { version: null, since: 0 };
        loading.current = null;
        setFrames([]);
        return;
      }
      const now = Date.now();
      if (loading.current && now - loading.current.since < LOAD_MS) return;
      if (playing.current.version === s.version && now - playing.current.since < REFRESH_MS) return;
      const key = nextKey.current++;
      loading.current = { key, since: now };
      setFrames((f) => [...f.filter((x) => x.ready), { key, orientation: s.orientation, ready: false }]);
    };
    const check = async () => {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 10_000);
      try {
        const res = await fetch(`${poll}?w=${window.innerWidth}&h=${window.innerHeight}${preview ? "&preview=1" : ""}`, { cache: "no-store", signal: abort.signal });
        if (res.ok && !stopped) apply((await res.json()) as State);
      } catch {
        // Offline: keep playing.
      } finally {
        clearTimeout(timer);
      }
    };
    apply(initial);
    void check();
    const timer = setInterval(check, POLL_MS);
    window.addEventListener("online", check);
    return () => {
      stopped = true;
      loading.current = null;
      clearInterval(timer);
      window.removeEventListener("online", check);
    };
    // `initial` is only where it starts; from then on the checks decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poll, preview]);

  useEffect(() => {
    const measure = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const moved = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), IDLE_MS);
    };
    moved();
    window.addEventListener("pointermove", moved);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", moved);
    };
  }, []);

  // The browser drops the lock whenever the page is hidden, so it is asked for again on return.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const hold = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (stopped) void got.release();
        else lock = got;
      } catch {
        // Refused (battery saver, no permission): the TV's own settings decide.
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", hold);
      void lock?.release();
    };
  }, []);

  const loaded = (key: number, frame: HTMLIFrameElement) => {
    if (loading.current?.key !== key) return;
    loading.current = null;
    const version = frame.contentDocument?.querySelector<HTMLElement>("[data-screen-version]")?.dataset.screenVersion;
    // An error page loads too. Leave what plays alone; the next check tries again.
    if (!version) return setFrames((f) => f.filter((x) => x.key !== key));
    playing.current = { version, since: Date.now() };
    setFrames((f) => f.map((x) => (x.key === key ? { ...x, ready: true } : x)));
    setTimeout(() => setFrames((f) => f.filter((x) => x.key >= key)), FADE_MS + 100);
  };

  return (
    <main data-screen-player="" style={{ position: "fixed", inset: 0, overflow: "hidden", background, cursor: idle ? "none" : undefined }}>
      {configured ? null : (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeContent: "center", gap: "1vmin", padding: "6vmin", textAlign: "center", fontFamily: "system-ui, sans-serif", background: "#111", color: "#eee" }}>
          <h1 style={{ margin: 0, fontSize: "4vmin", fontWeight: 600 }}>{text.title}</h1>
          <p style={{ margin: 0, fontSize: "2.4vmin", opacity: 0.7 }}>{text.body}</p>
        </div>
      )}
      {size
        ? frames.map((f) => {
            const { width, height } = STAGE[f.orientation];
            const scale = Math.min(size.w / width, size.h / height);
            return (
              <iframe
                key={f.key}
                src={stage}
                title=""
                tabIndex={-1}
                onLoad={(e) => loaded(f.key, e.currentTarget)}
                style={{
                  position: "absolute",
                  left: (size.w - width * scale) / 2,
                  top: (size.h - height * scale) / 2,
                  width,
                  height,
                  border: 0,
                  transform: scale === 1 ? undefined : `scale(${scale})`,
                  transformOrigin: "0 0",
                  opacity: f.ready ? 1 : 0,
                  transition: `opacity ${FADE_MS}ms ease`,
                  // Nobody is meant to click a TV, and the cursor belongs to the player.
                  pointerEvents: "none",
                }}
              />
            );
          })
        : null}
    </main>
  );
}
