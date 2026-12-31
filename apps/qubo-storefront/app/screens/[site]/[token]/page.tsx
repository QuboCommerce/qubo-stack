import { permanentRedirect } from "next/navigation";
import { viewportHex } from "@qubo/stylekit";
import { ScreenPlayer } from "@/components/screen-player";
import { screenSite } from "@/lib/screen";
import { requestPath } from "@/lib/site";

const TEXT = {
  fr: { title: "Cet écran n'est pas encore configuré", body: "Choisissez une page à afficher dans l'administration. L'écran démarrera tout seul." },
  nl: { title: "Dit scherm is nog niet ingesteld", body: "Kies in het beheer een pagina om te tonen. Het scherm start vanzelf." },
  en: { title: "This screen is not set up", body: "Choose a page to show in the admin. The screen starts by itself." },
};

/** What a TV opens. It frames the stage, keeps the TV awake and swaps in a new version once there is one. */
export default async function ScreenPage({ params, searchParams }: { params: Promise<{ site: string; token: string }>; searchParams: Promise<{ preview?: string }> }) {
  const { site: host, token } = await params;
  const site = await screenSite(host);
  if (site?.sf.redirectHost) permanentRedirect(`https://${site.sf.redirectHost}${await requestPath()}`);
  const state = site ? await site.client.getScreenState(token, { preview: true }) : null;
  const theme = site?.sf.theme;
  return (
    <ScreenPlayer
      stage={`${site?.sf.basePath ?? ""}/screen/${token}/stage`}
      poll={`/api/screen/${token}/version`}
      preview={(await searchParams).preview !== undefined}
      initial={{ orientation: state?.orientation ?? "landscape", version: state?.version ?? null }}
      background={theme ? viewportHex(theme) : "#000"}
      text={TEXT[(site?.sf.locale.slice(0, 2) ?? "en") as keyof typeof TEXT] ?? TEXT.en}
    />
  );
}
