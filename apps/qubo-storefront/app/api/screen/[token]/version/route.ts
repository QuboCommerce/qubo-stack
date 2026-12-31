import { screenSite } from "@/lib/screen";
import { previewSiteHost, requestHost } from "@/lib/hosts";

const headers = { "cache-control": "no-store" };
const number = (v: string | null) => (v && /^[1-9]\d{0,3}$/.test(v) ? v : undefined);

/** Asked by a screen every 30 s: is there something new to play? Asking is also its sign of life. */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const host = requestHost(req.headers);
  const site = await screenSite(encodeURIComponent(previewSiteHost(host) ?? host));
  if (!site) return Response.json({ error: "site_not_resolved" }, { status: 404, headers });
  const q = new URL(req.url).searchParams;
  const state = await site.client.getScreenState((await params).token, {
    preview: q.has("preview") || previewSiteHost(host) !== null,
    w: number(q.get("w")),
    h: number(q.get("h")),
    userAgent: req.headers.get("user-agent") ?? undefined,
  });
  // "Unknown" is an answer, not an error: only a clear answer may take a playing screen down.
  return Response.json(state ? { orientation: state.orientation, version: state.version } : { orientation: "landscape", version: null }, { headers });
}
