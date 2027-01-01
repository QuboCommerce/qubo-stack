import { z } from "zod";

export const APP_DISPLAYS = ["standalone", "minimal-ui", "browser"] as const;
export const APP_ORIENTATIONS = ["any", "portrait", "landscape"] as const;
export const APP_STATUS_BARS = ["default", "black", "black-translucent"] as const;
export const APP_SHORTCUTS_MAX = 4;
/** Categories of the W3C list that suit a business site; a manifest may hold any lowercase word. */
export const APP_CATEGORIES = [
  "beauty", "books", "business", "education", "entertainment", "events", "finance", "fitness", "food", "government", "health", "kids",
  "lifestyle", "magazines", "medical", "music", "navigation", "news", "photo", "productivity", "shopping", "social", "sports", "travel", "utilities",
] as const;

/** Everything the install sheet can say, in the order the settings show it. `{name}` and `{browser}` are filled in. */
export const appTextKeys = [
  "title", "body", "install", "installed", "shareIphone", "shareIpad", "shareBrowser", "addHome", "confirm", "mac", "menu", "openFirst", "unsupported", "copyLink",
] as const;
export type AppTextKey = (typeof appTextKeys)[number];
export type AppTexts = Record<AppTextKey, string>;

/** A picked library image. */
export type AppIcon = { assetId?: string; url: string; width?: number; height?: number };
export type AppShortcut = { name: string; shortName: string; page: string };

export type AppSettings = {
  enabled: boolean;
  /** Empty follows the site's name. */
  name: string;
  /** Under the icon on the home screen; empty follows the name. */
  shortName: string;
  description: string;
  display: (typeof APP_DISPLAYS)[number];
  orientation: (typeof APP_ORIENTATIONS)[number];
  /** Id of the page the app opens on; empty is the home page. */
  startPage: string;
  /** `page` is a page id. */
  shortcuts: AppShortcut[];
  categories: string[];
  /** Null follows the theme's brand mark. */
  icon: AppIcon | null;
  /** Also offer an icon that fills the shape Android cuts it to. */
  maskable: boolean;
  /** iOS only: the bar with the clock while the app is open. */
  statusBar: (typeof APP_STATUS_BARS)[number];
  /** Per locale, only the texts that differ from the built-in ones. */
  texts: Record<string, Partial<AppTexts>>;
};

/** What the storefront needs, in one language. Paths have no language prefix. */
export type PublicApp = Pick<AppSettings, "description" | "display" | "orientation" | "categories" | "icon" | "maskable" | "statusBar"> & {
  name: string;
  shortName: string;
  startPath: string;
  shortcuts: { name: string; shortName: string; path: string }[];
  texts: AppTexts;
};

const DEFAULTS: Record<"en" | "fr" | "nl", AppTexts> = {
  en: {
    title: "Install {name}",
    body: "Open it from your home screen, like any other app.",
    install: "Install",
    installed: "{name} is installed",
    shareIphone: "Tap Share in the bar at the bottom. If you only see three dots, tap those first.",
    shareIpad: "Tap Share in the bar at the top, next to the address.",
    shareBrowser: "Open the Share menu of this browser, next to the address or in its menu.",
    addHome: "Choose Add to Home Screen. Scroll down if it is not in view.",
    confirm: "Tap Add. The icon is now on your home screen.",
    mac: "In the menu bar, choose File, then Add to Dock.",
    menu: "Open the menu of this browser and choose Install or Add to Home screen.",
    openFirst: "This page is open inside another app, which cannot install it. Copy the link and open it in {browser}.",
    unsupported: "This browser cannot install websites. Copy the link and open it in {browser}.",
    copyLink: "Copy link",
  },
  fr: {
    title: "Installer {name}",
    body: "Ouvrez l'application depuis votre écran d'accueil, comme toutes les autres.",
    install: "Installer",
    installed: "L'application {name} est installée",
    shareIphone: "Touchez Partager dans la barre du bas. Si vous ne voyez que trois points, touchez-les d'abord.",
    shareIpad: "Touchez Partager dans la barre du haut, à côté de l'adresse.",
    shareBrowser: "Ouvrez le menu Partager de ce navigateur, à côté de l'adresse ou dans son menu.",
    addHome: "Choisissez Sur l'écran d'accueil. Faites défiler la liste si besoin.",
    confirm: "Touchez Ajouter. L'icône se trouve maintenant sur votre écran d'accueil.",
    mac: "Dans la barre des menus, choisissez Fichier, puis Ajouter au Dock.",
    menu: "Ouvrez le menu de ce navigateur et choisissez Installer ou Ajouter à l'écran d'accueil.",
    openFirst: "Cette page est ouverte dans une autre application, qui ne peut pas l'installer. Copiez le lien et ouvrez-le dans {browser}.",
    unsupported: "Ce navigateur ne peut pas installer de sites. Copiez le lien et ouvrez-le dans {browser}.",
    copyLink: "Copier le lien",
  },
  nl: {
    title: "{name} installeren",
    body: "Open de app vanaf uw beginscherm, zoals elke andere app.",
    install: "Installeren",
    installed: "{name} is geïnstalleerd",
    shareIphone: "Tik op Deel in de balk onderaan. Ziet u alleen drie puntjes, tik daar dan eerst op.",
    shareIpad: "Tik op Deel in de balk bovenaan, naast het adres.",
    shareBrowser: "Open het deelmenu van deze browser, naast het adres of in het menu.",
    addHome: "Kies Zet op beginscherm. Scrol omlaag als u het niet ziet.",
    confirm: "Tik op Voeg toe. Het pictogram staat nu op uw beginscherm.",
    mac: "Kies in de menubalk Archief en daarna Voeg toe aan Dock.",
    menu: "Open het menu van deze browser en kies Installeren of Toevoegen aan startscherm.",
    openFirst: "Deze pagina is geopend in een andere app, die ze niet kan installeren. Kopieer de link en open hem in {browser}.",
    unsupported: "Deze browser kan geen websites installeren. Kopieer de link en open hem in {browser}.",
    copyLink: "Link kopiëren",
  },
};

/** Built-in texts of a locale's language; English when there are none. */
export function appTextDefaults(locale: string): AppTexts {
  return DEFAULTS[locale.slice(0, 2).toLowerCase() as keyof typeof DEFAULTS] ?? DEFAULTS.en;
}

/** The texts of a filled-in form, without the blank ones and the ones left at their default. */
export function sparseAppTexts(locale: string, read: (key: AppTextKey) => string): Partial<AppTexts> {
  const defaults = appTextDefaults(locale);
  return Object.fromEntries(appTextKeys.map((k) => [k, read(k).trim()] as const).filter(([k, v]) => v && v !== defaults[k]));
}

export const APP_TEXT_MAX = 300;
/** Longer names are cut under the icon on most phones. */
export const APP_SHORT_NAME_LENGTH = 12;
export const APP_NAME_MAX = 60;
export const APP_DESCRIPTION_MAX = 300;

const line = (max: number) => z.string().trim().max(max).catch("");
const pageId = z.union([z.uuid(), z.literal("")]).catch("");
const schema = z.object({
  enabled: z.boolean().catch(false),
  name: line(APP_NAME_MAX),
  shortName: line(APP_NAME_MAX),
  description: line(APP_DESCRIPTION_MAX),
  display: z.enum(APP_DISPLAYS).catch("standalone"),
  orientation: z.enum(APP_ORIENTATIONS).catch("any"),
  startPage: pageId,
  shortcuts: z
    .array(z.object({ name: line(APP_NAME_MAX), shortName: line(APP_NAME_MAX), page: pageId }))
    .catch([])
    .transform((list) => list.filter((s) => s.name && s.page).slice(0, APP_SHORTCUTS_MAX)),
  categories: z.array(z.string().regex(/^[a-z][a-z0-9 -]{0,40}$/)).max(10).catch([]),
  icon: z
    .object({
      assetId: z.uuid().optional().catch(undefined),
      url: z.string().max(1000).regex(/^(https?:\/\/|\/(?!\/))/),
      width: z.number().positive().optional().catch(undefined),
      height: z.number().positive().optional().catch(undefined),
    })
    .nullable()
    .catch(null),
  maskable: z.boolean().catch(true),
  statusBar: z.enum(APP_STATUS_BARS).catch("default"),
  texts: z.record(z.string(), z.object(Object.fromEntries(appTextKeys.map((k) => [k, z.string().max(APP_TEXT_MAX).optional()])) as Record<AppTextKey, z.ZodOptional<z.ZodString>>)).catch({}),
});

/** Saved settings with every gap filled; `null` (never set up) is an app that is off. */
export const appSettings = (raw: unknown): AppSettings => schema.parse(raw && typeof raw === "object" ? raw : {});

/** The page ids an app points at. */
export const appPageIds = (s: AppSettings): string[] => [...new Set([s.startPage, ...s.shortcuts.map((x) => x.page)].filter(Boolean))];

/**
 * What a storefront page gets, or null while the site is not an app. `paths` holds the
 * published pages by id; a start page that is gone becomes the home page, a shortcut goes.
 */
export function publicApp(raw: unknown, { locale, siteName, paths }: { locale: string; siteName: string; paths: ReadonlyMap<string, string> }): PublicApp | null {
  const s = appSettings(raw);
  if (!s.enabled) return null;
  const name = s.name || siteName;
  return {
    name,
    shortName: s.shortName || name,
    description: s.description,
    display: s.display,
    orientation: s.orientation,
    startPath: paths.get(s.startPage) ?? "/",
    shortcuts: s.shortcuts.flatMap(({ page, ...x }) => {
      const path = paths.get(page);
      return path ? [{ ...x, path }] : [];
    }),
    categories: s.categories,
    icon: s.icon,
    maskable: s.maskable,
    statusBar: s.statusBar,
    texts: { ...appTextDefaults(locale), ...s.texts[locale] },
  };
}
