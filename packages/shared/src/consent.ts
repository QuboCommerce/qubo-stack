import { z } from "zod";
import type { ConsentCategory } from "./integrations";

/** Categories a visitor chooses about. `necessary` is always on. */
export const CONSENT_CHOICES = ["functional", "analytics", "marketing"] as const satisfies readonly ConsentCategory[];
export type ConsentChoice = (typeof CONSENT_CHOICES)[number];

export const CONSENT_STYLES = ["bar", "card", "modal"] as const;
export type ConsentStyle = (typeof CONSENT_STYLES)[number];

/** A bar only reads top or bottom; a card reads all four; a modal is always in the middle. */
export const CONSENT_POSITIONS = ["bottom-start", "bottom", "bottom-end", "top"] as const;
export type ConsentPosition = (typeof CONSENT_POSITIONS)[number];

type ByCategory = Record<ConsentCategory, string>;

export type ConsentTexts = {
  title: string;
  body: string;
  acceptAll: string;
  rejectAll: string;
  customise: string;
  save: string;
  categoryLabels: ByCategory;
  categoryHelp: ByCategory;
  placeholderTitle: string;
  placeholderBody: string;
  placeholderButton: string;
};

type SavedTexts = Partial<Omit<ConsentTexts, "categoryLabels" | "categoryHelp">> & { categoryLabels?: Partial<ByCategory>; categoryHelp?: Partial<ByCategory> };

export type ConsentSettings = {
  enabled: boolean;
  /** Which categories the site uses. */
  categories: Record<ConsentChoice, boolean>;
  style: ConsentStyle;
  position: ConsentPosition;
  /** The privacy or cookie policy, as a link field value. */
  policyLink: { kind: "page" | "url"; value: string } | null;
  /** Per locale, only the texts that differ from the built-in ones. */
  texts: Record<string, SavedTexts>;
};

/** What the storefront needs, in one language. */
export type PublicConsent = {
  /** Changes with the categories in use; a choice made for another version is asked again. */
  version: string;
  categories: ConsentChoice[];
  style: ConsentStyle;
  position: ConsentPosition;
  policyLink: ConsentSettings["policyLink"];
  texts: ConsentTexts;
};

const DEFAULTS: Record<"en" | "fr" | "nl", ConsentTexts> = {
  en: {
    title: "Your cookie choices",
    body: "This site uses cookies it needs to work. With your permission it also uses others, for the purposes listed under Choose. You can change your mind at any time.",
    acceptAll: "Accept all",
    rejectAll: "Reject all",
    customise: "Choose",
    save: "Save my choices",
    categoryLabels: { necessary: "Necessary", functional: "Functional", analytics: "Statistics", marketing: "Marketing" },
    categoryHelp: {
      necessary: "Keep the site working, for example your basket and this choice. Always on.",
      functional: "Show maps, online booking and other tools from outside providers.",
      analytics: "Count visits, so we learn which pages are useful.",
      marketing: "Play videos and show content from platforms that may use your visit for advertising.",
    },
    placeholderTitle: "Content from another provider",
    placeholderBody: "It is not loaded yet, because its provider may place cookies and receive data about your visit.",
    placeholderButton: "Allow and load",
  },
  fr: {
    title: "Vos choix en matière de cookies",
    body: "Ce site utilise des cookies nécessaires à son fonctionnement. Avec votre accord, il en utilise aussi d'autres, pour les usages listés sous Choisir. Vous pouvez changer d'avis à tout moment.",
    acceptAll: "Tout accepter",
    rejectAll: "Tout refuser",
    customise: "Choisir",
    save: "Enregistrer mes choix",
    categoryLabels: { necessary: "Nécessaires", functional: "Fonctionnels", analytics: "Statistiques", marketing: "Marketing" },
    categoryHelp: {
      necessary: "Font fonctionner le site, par exemple votre panier et ce choix. Toujours actifs.",
      functional: "Affichent les cartes, la réservation en ligne et d'autres outils de prestataires externes.",
      analytics: "Comptent les visites, pour savoir quelles pages sont utiles.",
      marketing: "Lisent les vidéos et affichent les contenus de plateformes qui peuvent utiliser votre visite à des fins publicitaires.",
    },
    placeholderTitle: "Contenu d'un autre prestataire",
    placeholderBody: "Il n'est pas encore chargé, car son prestataire peut placer des cookies et recevoir des données sur votre visite.",
    placeholderButton: "Autoriser et afficher",
  },
  nl: {
    title: "Uw cookievoorkeuren",
    body: "Deze site gebruikt cookies die nodig zijn om te werken. Met uw toestemming gebruikt ze ook andere, voor de doelen die onder Kiezen staan. U kunt uw keuze altijd wijzigen.",
    acceptAll: "Alles toestaan",
    rejectAll: "Alles weigeren",
    customise: "Kiezen",
    save: "Mijn keuze bewaren",
    categoryLabels: { necessary: "Noodzakelijk", functional: "Functioneel", analytics: "Statistieken", marketing: "Marketing" },
    categoryHelp: {
      necessary: "Laten de site werken, bijvoorbeeld uw winkelmandje en deze keuze. Altijd aan.",
      functional: "Tonen kaarten, online reserveren en andere hulpmiddelen van externe aanbieders.",
      analytics: "Tellen bezoeken, zodat we weten welke pagina's nuttig zijn.",
      marketing: "Spelen video's af en tonen inhoud van platformen die uw bezoek voor reclame kunnen gebruiken.",
    },
    placeholderTitle: "Inhoud van een andere aanbieder",
    placeholderBody: "Dit is nog niet geladen, omdat de aanbieder cookies kan plaatsen en gegevens over uw bezoek kan ontvangen.",
    placeholderButton: "Toestaan en laden",
  },
};

/** Built-in texts of a locale's language; English when there are none. */
export function consentTextDefaults(locale: string): ConsentTexts {
  return DEFAULTS[locale.slice(0, 2).toLowerCase() as keyof typeof DEFAULTS] ?? DEFAULTS.en;
}

const categories = ["necessary", ...CONSENT_CHOICES] as const;
type FlatKey = Exclude<keyof ConsentTexts, "categoryLabels" | "categoryHelp">;
export type ConsentTextPath = FlatKey | `${"categoryLabels" | "categoryHelp"}.${ConsentCategory}`;

/** Every text a site can change, in the order the settings show them. */
export const consentTextPaths: ConsentTextPath[] = [
  ...(["title", "body", "acceptAll", "rejectAll", "customise", "save"] as const),
  ...categories.flatMap((c) => [`categoryLabels.${c}`, `categoryHelp.${c}`] as const),
  ...(["placeholderTitle", "placeholderBody", "placeholderButton"] as const),
];

export function textAt(texts: SavedTexts, path: ConsentTextPath): string {
  const [key, category] = path.split(".") as [keyof ConsentTexts, ConsentCategory | undefined];
  const value = texts[key];
  return (typeof value === "string" ? value : category && value ? value[category] : "") ?? "";
}

/** The texts of a filled-in form, without the blank ones and the ones left at their default. */
export function sparseConsentTexts(locale: string, read: (path: ConsentTextPath) => string): SavedTexts {
  const defaults = consentTextDefaults(locale);
  const out: SavedTexts = {};
  for (const path of consentTextPaths) {
    const value = read(path).trim();
    if (!value || value === textAt(defaults, path)) continue;
    const [key, category] = path.split(".");
    if (category) Object.assign(out, { [key!]: { ...(out[key as "categoryLabels"] ?? {}), [category]: value } });
    else Object.assign(out, { [key!]: value });
  }
  return out;
}

export const CONSENT_TEXT_MAX = 1000;
const text = z.string().max(CONSENT_TEXT_MAX).optional();
const byCategory = z.object({ necessary: text, functional: text, analytics: text, marketing: text }).optional();
const savedTexts = z.object({
  title: text,
  body: text,
  acceptAll: text,
  rejectAll: text,
  customise: text,
  save: text,
  categoryLabels: byCategory,
  categoryHelp: byCategory,
  placeholderTitle: text,
  placeholderBody: text,
  placeholderButton: text,
});

const schema = z.object({
  enabled: z.boolean().catch(false),
  categories: z
    .object({ functional: z.boolean().catch(true), analytics: z.boolean().catch(true), marketing: z.boolean().catch(true) })
    .catch({ functional: true, analytics: true, marketing: true }),
  style: z.enum(CONSENT_STYLES).catch("card"),
  position: z.enum(CONSENT_POSITIONS).catch("bottom-start"),
  policyLink: z
    .discriminatedUnion("kind", [z.object({ kind: z.literal("page"), value: z.string().min(1).max(500) }), z.object({ kind: z.literal("url"), value: z.string().max(500).regex(/^(https?:\/\/|\/(?!\/))/) })])
    .nullable()
    .catch(null),
  texts: z.record(z.string(), savedTexts).catch({}),
});

/** Saved settings with every gap filled; `null` (never set up) is a banner that is off. */
export const consentSettings = (raw: unknown): ConsentSettings => schema.parse(raw && typeof raw === "object" ? raw : {});

/** What a storefront page gets, or null while the site asks for no consent. */
export function publicConsent(raw: unknown, locale: string): PublicConsent | null {
  const s = consentSettings(raw);
  if (!s.enabled) return null;
  const used = CONSENT_CHOICES.filter((c) => s.categories[c]);
  const defaults = consentTextDefaults(locale);
  const own = s.texts[locale] ?? {};
  return {
    version: used.join(".") || "none",
    categories: used,
    style: s.style,
    position: s.position,
    policyLink: s.policyLink,
    texts: {
      ...defaults,
      ...own,
      categoryLabels: { ...defaults.categoryLabels, ...own.categoryLabels },
      categoryHelp: { ...defaults.categoryHelp, ...own.categoryHelp },
    },
  };
}

const bareHost = (host: string) => host.toLowerCase().replace(/:\d+$/, "").replace(/^www\./, "");

/** The measurement id for a request host. `exact` leaves out hosts that are not listed. */
export function ga4Id(ids: readonly { hostname: string; id: string }[], host: string, exact = false): string | null {
  return ids.find((r) => bareHost(r.hostname) === bareHost(host))?.id ?? (exact ? null : (ids[0]?.id ?? null));
}
