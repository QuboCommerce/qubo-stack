import { appManifest } from "@/lib/app";
import { getStorefront, hostFromParam } from "@/lib/site";

// Host-resolved at request time; never prerender at build (no API there).
export const dynamic = "force-dynamic";

/** Per-host web app manifest, in the language of the page that links it. 404 while the site is not an app. */
export async function GET(_req: Request, { params }: { params: Promise<{ site: string }> }) {
  const sf = await getStorefront(hostFromParam((await params).site));
  const manifest = sf && appManifest(sf);
  if (!manifest) return new Response("Not found", { status: 404 });
  return Response.json(manifest, { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=300" } });
}
