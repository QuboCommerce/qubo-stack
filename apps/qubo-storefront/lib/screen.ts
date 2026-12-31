import { getStorefront, draftClient, hostFromParam } from "./site";

/** The site of a screen request with a client that never caches: a screen must see a publish at its next check. */
export async function screenSite(siteParam: string) {
  const sf = await getStorefront(hostFromParam(siteParam));
  return sf ? { sf, client: draftClient(sf) } : null;
}
