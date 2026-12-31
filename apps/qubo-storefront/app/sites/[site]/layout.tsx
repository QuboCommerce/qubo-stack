import type { Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import { permanentRedirect } from "next/navigation";
import { instantiate, registry } from "@qubo/blocks";
import { appScript, arrivalScript, mayArriveCovered } from "@qubo/blocks/runtime";
import { tokenHex } from "@qubo/stylekit";
import { manifestUrl } from "@/lib/app";
import { RenderView } from "@/lib/render";
import { JsonLd, siteLd } from "@/lib/seo";
import { getStorefront, hostFromParam, requestPath, type Storefront } from "@/lib/site";

const escapeHtml = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Maintenance page: the site's `maintenance` template, else a built-in notice with the settings message. */
async function Maintenance({ sf }: { sf: Storefront }) {
  const tpl = await sf.client.getTemplate("maintenance");
  const fr = sf.locale.startsWith("fr");
  const body = tpl?.data ?? {
    root: { props: {} },
    content: [
      instantiate(registry, "RichText", {
        props: {
          align: "center",
          content: [
            { type: "Heading", props: { text: fr ? "Nous revenons bientôt" : "We'll be back soon", level: "h1" } },
            { type: "Text", props: { body: `<p>${escapeHtml(sf.maintenance?.message || (fr ? "Le site est en maintenance." : "The site is undergoing maintenance."))}</p>` } },
          ],
        },
      }),
    ],
  };
  return <RenderView sf={sf} body={body} documentId={tpl?.documentId} />;
}

/** Next merges this over its default `width=device-width, initial-scale=1`. */
export async function generateViewport({ params }: { params: Promise<{ site: string }> }): Promise<Viewport> {
  // Redirects and "not found" thrown while resolving the host are the layout's to handle.
  const sf = await getStorefront(hostFromParam((await params).site)).catch(() => null);
  const themeColor = sf?.theme && tokenHex(sf.theme, sf.theme.frame.viewportColor);
  return { viewportFit: "cover", ...(themeColor ? { themeColor } : {}) };
}

/** The page reaches under the notch and the home indicator; blocks read these to stay clear of them. */
const safeAreas = Object.fromEntries(["top", "right", "bottom", "left"].map((side) => [`--qb-safe-${side}`, `env(safe-area-inset-${side}, 0px)`])) as CSSProperties;

// Root layout per host: <html lang> follows the site's locale.
export default async function SiteLayout({ children, params }: { children: ReactNode; params: Promise<{ site: string }> }) {
  const sf = await getStorefront(hostFromParam((await params).site));
  if (sf?.redirectHost) permanentRedirect(`https://${sf.redirectHost}${await requestPath()}`);
  return (
    // The arrival script may set `data-qb-arriving` on <html> before hydration.
    <html lang={sf?.locale ?? "en"} style={{ height: "100%", ...safeAreas }} suppressHydrationWarning>
      {/* The theme root fills the viewport, so short pages keep the theme background. */}
      <body style={{ margin: 0, height: "100%" }}>
        {sf?.app ? (
          <>
            {/* Preview hosts only answer with their cookie, which a manifest request leaves out by default. */}
            <link rel="manifest" href={manifestUrl(sf)} crossOrigin="use-credentials" />
            <script dangerouslySetInnerHTML={{ __html: appScript() }} />
          </>
        ) : null}
        {/* Before first paint: keeps the previous page's transition cover up while this one loads. */}
        {mayArriveCovered(sf?.theme) ? <script dangerouslySetInnerHTML={{ __html: arrivalScript() }} /> : null}
        {sf?.maintenance ? <Maintenance sf={sf} /> : children}
        {sf && !sf.maintenance ? <JsonLd data={siteLd(sf)} /> : null}
      </body>
    </html>
  );
}
