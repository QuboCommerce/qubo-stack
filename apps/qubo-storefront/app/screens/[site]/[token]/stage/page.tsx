import { RenderView } from "@/lib/render";
import { screenSite } from "@/lib/screen";
import { parseTheme } from "@/lib/site";

/**
 * What a screen plays, drawn at the fixed stage size inside the player's frame.
 * `data-screen-version` tells the player which version it got. Theme and page
 * come from one uncached answer, so a screen never keeps a theme that was
 * about to be replaced.
 */
export default async function ScreenStage({ params }: { params: Promise<{ site: string; token: string }> }) {
  const { site: host, token } = await params;
  const site = await screenSite(host);
  const view = site && (await site.client.getScreen(token));
  if (!view) return null;
  return (
    <div data-screen-version={view.version} style={{ height: "100%" }}>
      <RenderView sf={{ ...site.sf, theme: parseTheme(view.theme, site.sf.host) }} body={view.data} documentId={view.documentId} unattended />
    </div>
  );
}
