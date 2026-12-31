import { isAppIconName } from "@qubo/storage";
import { serveAppIcon } from "@qubo/storage/server";
import { appColor, appIconImage, appIconVersion } from "@/lib/app";
import { getStorefront, hostFromParam } from "@/lib/site";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The app icon as a square PNG: `/app-icon/<name>.png?v=<version>`. */
export async function GET(req: Request, { params }: { params: Promise<{ site: string; file: string }> }) {
  const { site, file } = await params;
  const name = file.replace(/\.png$/, "");
  const sf = await getStorefront(hostFromParam(site));
  if (!sf?.app || name === file || !isAppIconName(name)) return new Response("Not found", { status: 404 });
  const res = await serveAppIcon(appIconImage(sf), name, appColor(sf));
  // Without the current version the same address can show another picture later.
  if (res.ok && new URL(req.url).searchParams.get("v") !== appIconVersion(sf)) res.headers.set("cache-control", "public, max-age=300");
  return res;
}
