/** Kept dependency-free: the proxy and the browser both use it. */

/** Every screen page is drawn at one of these sizes and scaled to the TV, so it looks the same on all of them. */
export const STAGE = { landscape: { width: 1920, height: 1080 }, portrait: { width: 1080, height: 1920 } } as const;

/** `/screen`, `/screen/<token>` and its `/stage`, without the language prefix; null for any other path. */
export function screenRoute(path: string): { token: string; stage: boolean } | null {
  const m = /^\/screen(?:\/([A-Za-z0-9_-]+)(\/stage)?)?\/?$/.exec(path);
  return m ? { token: m[1] ?? "default", stage: Boolean(m[2]) } : null;
}
