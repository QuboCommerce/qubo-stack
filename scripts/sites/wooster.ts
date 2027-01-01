/**
 * Wooster: builds the brand site (theme, header, footer, home, privacy page)
 * from code so it can be replayed on any environment of the H&M organisation.
 *
 *   set -a; . ./.env; set +a; bun run scripts/sites/wooster.ts
 *
 * Creates the site when it does not exist yet. Everything it writes is a
 * published draft, so the merchant keeps editing in the Studio afterwards.
 * Brief and facts: `.plans/wooster-site.md`. Product figures other than the
 * Baker 800 sheet are not confirmed, so the copy names models without numbers.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { and, eq } from "drizzle-orm";
import { db } from "@qubo/db/client";
import { asset, sectionGroup, site, siteSettings, template, theme } from "@qubo/db/schema";
import { instantiate, registry, validateDocument, type DocumentData, type SlotNode } from "@qubo/blocks";
import { woosterTheme } from "@qubo/stylekit";
import { mediaUrl } from "@qubo/storage";
import { uploadAsset } from "@qubo/storage/media";
import { createPage, createSite, forceSaveDraft, getTheme, listPages, notifyRevalidate, publish, publishTheme, saveThemeDraft, updatePage, type Scope } from "@qubo/studio";

const SITE_SLUG = process.env.WOOSTER_SITE_SLUG || "wooster";
const ORG_ID = process.env.WOOSTER_ORG_ID || "cae6c108-8852-4afc-9422-e0b46b053dda";
const ROOT = join(import.meta.dir, "../..");
const ATTACH = join(ROOT, "../ref-material/assets/manus-attach");
const SCRATCH = join(ROOT, ".scratch/wooster");

// ------------------------------------------------------------------ facts ---

const dealer = {
  legal: "H.M. Catering Equipment s.a.",
  name: "HM Froid",
  street: "Avenue Raymond Vanderbruggen 18-20",
  city: "1070 Anderlecht",
  phone: "+32 2 411 80 02",
  phoneLink: "+3224118002",
  email: "info@hmfroid.be",
  hours: "Lun-Ven : 9h-18h\nSam : 10h-16h",
};

// ------------------------------------------------------------------ nodes ---

type Props = Record<string, unknown>;
type Link = { kind: "url" | "page" | "collection" | "anchor" | "email" | "phone"; value: string };
type Media = { assetId: string; url: string; alt: string; width?: number; height?: number };

/** Header and footer are site wide, so anchors go through the home page. */
const home = (id: string): Link => ({ kind: "url", value: `/#${id}` });
const pageLink = (slug: string): Link => ({ kind: "page", value: slug });
const phoneLink: Link = { kind: "phone", value: dealer.phoneLink };
const emailLink: Link = { kind: "email", value: dealer.email };

const node = (type: string, props: Props = {}): SlotNode => ({ type, props: props as SlotNode["props"] });
const section = (type: string, props: Props = {}): SlotNode => instantiate(registry, type, { props });
const chrome = (o: Props) => ({ section: { entrance: "inherit", ...o } });

const heading = (text: string, o: Props = {}) => node("Heading", { text, level: "h2", align: "inherit", ...o });
const text = (body: string, o: Props = {}) => node("Text", { body, ...o });
const p = (...paras: string[]) => text(paras.map((s) => `<p>${s}</p>`).join(""));
const eyebrow = (t: string, o: Props = {}) => node("Eyebrow", { text: t, look: "text", align: "inherit", ...o });
const button = (label: string, link: Link, emphasis: "primary" | "outline" | "ghost" = "primary", o: Props = {}) => node("Button", { label, link, emphasis, ...o });
const buttons = (...items: SlotNode[]) => node("ButtonGroup", { buttons: items, align: "start", gap: "xs" });
const glyph = (id: string, o: Props = {}) => node("Icon", { icon: `glyph:${id}`, size: "lg", tone: "primary", framed: false, ...o });
const image = (m: Media | undefined, o: Props = {}) => node("Image", { image: m ?? null, aspect: "auto", fit: "cover", radius: { step: "none" }, ...o });
const ambiance = (m: Media | undefined, aspect = "4/5") => image(m, { aspect, caption: "Visuel d'ambiance", captionPosition: "overlay", captionStyle: "plate" });

// ------------------------------------------------------------------ media ---

/** Library filename (what search engines see), file on disk, alt text. */
const files = {
  logo: ["wooster-logo.svg", join(SCRATCH, "svg/wooster-logo.svg"), "Wooster"],
  logoInverse: ["wooster-logo-blanc.svg", join(SCRATCH, "svg/wooster-logo-inverse.svg"), "Wooster"],
  twoDoor: ["wooster-armoire-refrigeree-deux-portes.jpg", join(ATTACH, "wooster-cabinet-2door-1200l.jpg"), "Armoire réfrigérée Wooster à deux portes pleines en inox"],
  oneDoor: ["wooster-armoire-refrigeree-une-porte.jpg", join(ATTACH, "wooster-cabinet-1door-700l.jpg"), "Armoire réfrigérée Wooster à une porte pleine en inox"],
  bc311: ["wooster-cellule-refroidissement-rapide-bc311.jpg", join(ATTACH, "wooster-blast-chiller-bc311.jpg"), "Cellule de refroidissement rapide Wooster BC311"],
  bc1011: ["wooster-cellule-refroidissement-rapide-bc1011.jpg", join(ATTACH, "wooster-blast-chiller-bc1011.jpg"), "Cellule de refroidissement rapide Wooster BC1011"],
  oneDoorCut: ["wooster-armoire-refrigeree-une-porte-detouree.webp", join(SCRATCH, "cutout/wooster-cabinet-1door-700l.webp"), "Armoire réfrigérée Wooster à une porte pleine en inox"],
  twoDoorCut: ["wooster-armoire-refrigeree-deux-portes-detouree.webp", join(SCRATCH, "cutout/wooster-cabinet-2door-1200l.webp"), "Armoire réfrigérée Wooster à deux portes pleines en inox"],
  bc311Cut: ["wooster-cellule-refroidissement-rapide-bc311-detouree.webp", join(SCRATCH, "cutout/wooster-blast-chiller-bc311.webp"), "Cellule de refroidissement rapide Wooster BC311"],
  bc1011Cut: ["wooster-cellule-refroidissement-rapide-bc1011-detouree.webp", join(SCRATCH, "cutout/wooster-blast-chiller-bc1011.webp"), "Cellule de refroidissement rapide Wooster BC1011"],
  bakerInside: ["wooster-baker-800-interieur-glissieres-600x400.jpg", join(ATTACH, "wooster-baker-800-interior.jpg"), "Intérieur de l'armoire Baker 800 avec glissières pour plaques 600\u00a0×\u00a0400"],
  pass: ["wooster-ambiance-passe-cuisine.webp", join(SCRATCH, "gen/passe-cuisine-gastronomique.webp"), "Assiettes de langoustines dressées sur le passe en inox, armoires réfrigérées en arrière-plan"],
  pastry: ["wooster-ambiance-laboratoire-patisserie.webp", join(SCRATCH, "gen/laboratoire-patisserie-entremets.webp"), "Entremets sur plaque dans un laboratoire de pâtisserie"],
  bar: ["wooster-ambiance-bar-hotel.webp", join(SCRATCH, "gen/bar-hotel-coupes-givrees.webp"), "Coupes givrées sur le comptoir d'un bar d'hôtel"],
  frost: ["wooster-ambiance-givre-inox.webp", join(SCRATCH, "gen/givre-inox-brosse.webp"), ""],
} as const;

type Kit = Record<keyof typeof files, Media> & { bakerFront?: Media };

function toMedia(row: typeof asset.$inferSelect, alt: string): Media {
  const ext = row.filename.split(".").pop() || "jpg";
  return { assetId: row.id, url: mediaUrl(row.organizationId, row.id, ext), alt: row.alt || alt, ...(row.width ? { width: row.width } : {}), ...(row.height ? { height: row.height } : {}) };
}

async function media(orgId: string, siteId: string, userId: string): Promise<Kit> {
  const rows = await db.select().from(asset).where(eq(asset.organizationId, orgId));
  const out = {} as Kit;
  for (const [key, [filename, path, alt]] of Object.entries(files)) {
    let row = rows.find((r) => r.filename === filename);
    if (!row) {
      const bytes = new Uint8Array(await readFile(path));
      const res = await uploadAsset({ orgId, siteId, userId, filename, bytes, alt });
      if (!res.ok) throw new Error(`upload ${filename}: ${res.error}`);
      console.log(`  ${res.duplicate ? "reused" : "uploaded"} ${filename}`);
      [row] = await db.select().from(asset).where(eq(asset.id, res.item.id));
    }
    (out as Record<string, Media>)[key] = toMedia(row!, alt);
  }
  // The Baker 800 front shot already sits in the HM Froid library.
  const baker = rows.find((r) => r.filename === "1271678443baker.jpg");
  if (baker) out.bakerFront = toMedia(baker, "Armoire pâtissière Wooster Baker 800, porte fermée");
  return out;
}

// ------------------------------------------------------------- documents ---

function headerDoc(kit: Kit): DocumentData {
  return {
    root: { props: {} },
    content: [
      section("SiteHeader", {
        logo: kit.logo,
        logoDark: kit.logoInverse,
        name: "Wooster",
        links: [
          { label: "La gamme", link: home("gamme") },
          { label: "Baker 800", link: home("baker-800") },
          { label: "Où acheter", link: home("ou-acheter") },
        ],
        position: "sticky",
        showSearch: false,
        showAccount: false,
        showCart: false,
        modeSwitch: true,
        modeLabel: "Passer en mode clair ou sombre",
        ctaLabel: "Demander un devis",
        ctaLink: home("devis"),
      }),
    ],
  };
}

function footerDoc(kit: Kit): DocumentData {
  return {
    root: { props: {} },
    content: [
      section("SiteFooter", {
        logo: kit.logoInverse,
        name: "Wooster",
        blurb: `Armoires réfrigérées et cellules de refroidissement rapide pour la restauration, la pâtisserie et l'hôtellerie. En Belgique, Wooster est distribué par ${dealer.name}.`,
        columns: [
          {
            title: "Wooster",
            links: [
              { label: "La gamme", link: home("gamme") },
              { label: "Baker 800", link: home("baker-800") },
              { label: "Refroidissement rapide", link: home("refroidissement-rapide") },
            ],
          },
          {
            title: "Contact",
            links: [
              { label: "Où acheter", link: home("ou-acheter") },
              { label: "Demander un devis", link: home("devis") },
              { label: "Confidentialité", link: pageLink("confidentialite") },
            ],
          },
        ],
        email: dealer.email,
        phone: dealer.phone,
        address: `${dealer.street}\n${dealer.city}`,
        legal: "© {year} {site}. Les visuels d'ambiance sont des illustrations.",
        ...chrome({ scheme: "deep" }),
      }),
    ],
  };
}

function homeDoc(kit: Kit): DocumentData {
  const hero = section("Section", {
    content: [
      node("Columns", {
        ratio: "3:2",
        gap: "xl",
        alignItems: "center",
        reverseOnMobile: false,
        left: [
          eyebrow("Pour les cuisines professionnelles"),
          heading("Armoires réfrigérées et cellules de refroidissement", { level: "h1", size: "4", font: "display" }),
          p(
            "Des armoires à une ou deux portes, une armoire pâtissière pour plaques 600\u00a0×\u00a0400 et deux cellules de refroidissement rapide. Pour les restaurants, les pâtisseries et les hôtels.",
            `En Belgique, la gamme est conseillée, vendue et livrée par ${dealer.name} à Anderlecht.`,
          ),
          buttons(button("Demander un devis", home("devis")), button("Voir la gamme", home("gamme"), "ghost")),
        ],
        right: [
          image(kit.twoDoorCut, {
            fit: "contain",
            priority: true,
            caption: "Armoire deux portes",
            captionPosition: "overlay",
            captionStyle: "plate",
            annotations: [
              { label: "Commande et affichage", x: 78, y: 12, side: "left" },
              { label: "Portes pleines en inox", x: 41, y: 45, side: "left" },
            ],
          }),
        ],
      }),
    ],
    align: "left",
    ...chrome({ scheme: "paper", width: "wide", spacingTop: "2xl", spacingBottom: "2xl", background: { gradient: "cold-light" }, entrance: "none" }),
  });

  const statement = section("Section", {
    content: [
      heading("Une armoire froide se juge en plein service, quand les portes s'ouvrent sans arrêt et que la cuisine chauffe.", { size: "3", font: "heading", align: "center" }),
    ],
    align: "center",
    ...chrome({ scheme: "paper", width: "narrow", spacingTop: "xl", spacingBottom: "xl" }),
  });

  const card = (m: Media | undefined, g: string, title: string, body: string) =>
    node("Card", {
      image: null,
      look: "corner",
      padding: "sm",
      hover: "none",
      content: [image(m, { fit: "contain", aspect: "4/5", zoom: true }), glyph(g, { size: "md" }), heading(title, { level: "h3", size: "2" }), text(`<p>${body}</p>`, { tone: "muted" })],
    });

  const range = section("Section", {
    content: [
      eyebrow("La gamme"),
      heading("Quatre modèles pour la cuisine, un cinquième pour la pâtisserie", { size: "4", font: "display" }),
      node("Grid", {
        columns: { base: 2, md: 2, lg: 4 },
        gap: "md",
        items: [
          card(kit.oneDoorCut, "corner-badge", "Armoire une porte", "Pour une ligne de service ou une réserve où la place compte."),
          card(kit.twoDoorCut, "two-doors", "Armoire deux portes", "Deux portes pleines pour la cuisine qui stocke pour toute la journée."),
          card(kit.bc311Cut, "blast", "Cellule BC311", "Refroidissement rapide au format compact, sous un plan de travail ou à côté du four."),
          card(kit.bc1011Cut, "frost", "Cellule BC1011", "Le grand format de refroidissement rapide, pour les productions du laboratoire."),
        ],
      }),
      text("<p>Le Baker 800, l'armoire pâtissière, est présenté juste en dessous. Capacités et températures de chaque modèle sur demande.</p>", { tone: "muted", size: "-1" }),
    ],
    align: "left",
    ...chrome({ scheme: "paper", width: "wide", anchorId: "gamme" }),
  });

  const baker = section("Section", {
    content: [
      node("Columns", {
        ratio: "1:1",
        gap: "xl",
        alignItems: "start",
        reverseOnMobile: false,
        left: [
          image(kit.bakerInside, {
            aspect: "4/5",
            annotations: [
              { label: "Glissières 600\u00a0×\u00a0400", x: 30, y: 40, side: "left" },
              { label: "Dix niveaux", x: 70, y: 62, side: "right" },
            ],
          }),
        ],
        right: [
          eyebrow("Pâtisserie et boulangerie"),
          heading("Baker 800", { size: "5", font: "display" }),
          p("Une armoire de 612 litres construite autour de la plaque pâtissière 600\u00a0×\u00a0400. Les plaques glissent sur rails, sur dix niveaux espacés de 10,5\u00a0cm, et ressortent sans qu'on touche au décor."),
          node("Specs", {
            title: "Fiche technique",
            rows: [
              { label: "Volume net", value: "612 L" },
              { label: "Dimensions (l × p × h)", value: "740 × 990 × 2010 mm" },
              { label: "Poids", value: "140 kg" },
              { label: "Alimentation", value: "230 V / 50 Hz" },
              { label: "Puissance", value: "230 W" },
              { label: "Niveaux", value: "10, espacés de 10,5\u00a0cm" },
              { label: "Plaques", value: "600\u00a0×\u00a0400 mm" },
              { label: "Température", value: "Sur demande" },
            ],
            note: "Données du fabricant. La fiche complète est envoyée avec le devis.",
            values: "mono",
            columns: "1",
          }),
          buttons(button("Demander un devis pour le Baker 800", home("devis"))),
        ],
      }),
    ],
    align: "left",
    ...chrome({ scheme: "stone", width: "wide", anchorId: "baker-800" }),
  });

  const blast = section("Section", {
    content: [
      node("Columns", {
        ratio: "1:1",
        gap: "xl",
        alignItems: "center",
        reverseOnMobile: true,
        left: [
          glyph("blast", { size: "xl", tone: "accent" }),
          eyebrow("Refroidissement rapide"),
          heading("Du four au froid sans attendre", { size: "4", font: "display" }),
          p(
            "Une préparation qui refroidit à l'air libre passe des heures dans la plage de température où les bactéries se multiplient. Une cellule de refroidissement rapide raccourcit ce passage à quelques dizaines de minutes et garde le produit tel qu'il est sorti du four.",
            "Les cellules BC311 et BC1011 servent aux cuisines qui préparent à l'avance : sauces, fonds, crèmes, plats en barquette.",
          ),
        ],
        right: [image(kit.bc311Cut, { fit: "contain", zoom: true, caption: "Cellule BC311", captionPosition: "overlay", captionStyle: "plate" })],
      }),
    ],
    align: "left",
    ...chrome({ scheme: "navy", width: "wide", anchorId: "refroidissement-rapide", background: { gradient: "door-light", texture: "brushed-lines" } }),
  });

  const places = section("Section", {
    content: [
      heading("Au passe, au laboratoire, derrière le bar", { size: "4", font: "display" }),
      node("Grid", {
        columns: { base: 1, md: 3 },
        gap: "md",
        items: [ambiance(kit.pass, "4/5"), ambiance(kit.pastry, "4/5"), ambiance(kit.bar, "4/5")],
      }),
    ],
    align: "left",
    ...chrome({ scheme: "paper", width: "wide", spacingBottom: "lg" }),
  });

  const where = section("Map", {
    header: {
      eyebrow: "Où acheter",
      title: `${dealer.name}, Anderlecht`,
      intro: `${dealer.name} distribue Wooster en Belgique. L'équipe conseille sur le choix du modèle, établit les devis et livre dans tout le pays. Le showroom est ouvert du lundi au samedi.`,
      align: "start",
      titleSize: "4",
    },
    address: `${dealer.name}\n${dealer.street}\n${dealer.city}`,
    height: "md",
    showDetails: true,
    directionsLabel: "Itinéraire",
    ...chrome({ scheme: "stone", width: "wide", anchorId: "ou-acheter" }),
  });

  const contact = section("ContactForm", {
    header: {
      eyebrow: "Devis",
      title: "Demander un devis",
      intro: `Dites-nous quel modèle vous intéresse et pour quel établissement. ${dealer.name} vous répond par e-mail ou par téléphone.`,
      align: "start",
      titleSize: "4",
    },
    fields: [
      { label: "Nom", name: "name", type: "text", required: true, width: "half", options: "" },
      { label: "E-mail", name: "email", type: "email", required: true, width: "half", options: "" },
      { label: "Téléphone", name: "phone", type: "tel", required: false, width: "half", options: "" },
      { label: "Établissement", name: "establishment", type: "select", required: true, width: "half", options: "Restaurant\nPâtisserie ou boulangerie\nHôtel\nAutre" },
      { label: "Modèle", name: "model", type: "select", required: false, width: "full", options: "Armoire une porte\nArmoire deux portes\nBaker 800\nCellule BC311\nCellule BC1011\nPas encore décidé" },
      { label: "Message", name: "message", type: "textarea", required: true, width: "full", options: "" },
    ],
    submitLabel: "Envoyer la demande",
    successMessage: `Merci, votre demande est arrivée chez ${dealer.name}.`,
    formKey: "contact",
    details: { show: true, phone: dealer.phone, email: dealer.email, address: `${dealer.street}\n${dealer.city}`, hours: dealer.hours },
    ...chrome({ scheme: "deep", width: "wide", anchorId: "devis", background: { media: kit.frost, overlay: 55, fit: "cover" } }),
  });

  return { root: { props: { title: "Wooster" } }, content: [hero, statement, range, baker, blast, places, where, contact] };
}

function privacyDoc(): DocumentData {
  const sections: [string, string | string[]][] = [
    ["Données collectées", ["Formulaire de devis : nom, e-mail, téléphone, type d'établissement, modèle et message", "Données techniques nécessaires au fonctionnement du site : adresse IP, journaux de connexion"]],
    ["Pourquoi", ["Répondre à votre demande et établir un devis", "Assurer la sécurité du site"]],
    ["Combien de temps", "Les demandes de devis sont conservées deux ans après le dernier échange."],
    ["Avec qui", "Vos données ne sont pas vendues. Elles sont partagées uniquement avec l'hébergeur du site."],
    ["Cookies", "Le site n'utilise que des cookies techniques. Aucun cookie publicitaire ni de suivi tiers n'est déposé."],
    ["Vos droits", `Vous pouvez demander l'accès, la rectification ou la suppression de vos données en écrivant à ${dealer.email}. Vous pouvez aussi introduire une réclamation auprès de l'Autorité de protection des données (APD).`],
  ];
  const content = [
    heading("Politique de confidentialité", { level: "h1", size: "5", font: "display" }),
    p(`${dealer.legal} (${dealer.name}), distributeur de Wooster en Belgique, est responsable du traitement des données envoyées via ce site.`),
    ...sections.flatMap(([hd, body]) => [
      heading(hd, { size: "3" }),
      Array.isArray(body) ? node("List", { items: body.map((t) => ({ text: t })), marker: "bullet" }) : p(body),
    ]),
  ];
  return { root: { props: { title: "Politique de confidentialité" } }, content: [section("RichText", { content, align: "start", ...chrome({ spacingTop: "xl", spacingBottom: "xl" }) })] };
}

// ----------------------------------------------------------------- writes ---

function check(label: string, data: DocumentData) {
  const issues = validateDocument(data, registry);
  if (issues.length) {
    console.error(`[${label}]`, issues);
    throw new Error(`${label}: ${issues.length} validation issues`);
  }
  return data;
}

async function writeDocument(scope: Scope, id: string, label: string, data: DocumentData) {
  await forceSaveDraft(scope, { id, data: check(label, data) });
  await publish(scope, { id, label: "Wooster build" });
  console.log(`  published ${label}`);
}

async function main() {
  let [s] = await db.select().from(site).where(eq(site.slug, SITE_SLUG)).limit(1);
  const userId = process.env.WOOSTER_USER_ID || (await db.select().from(asset).where(eq(asset.organizationId, ORG_ID)).limit(1))[0]?.createdById;
  if (!userId) throw new Error("no user: set WOOSTER_USER_ID");
  if (!s) {
    const created = await createSite({ organizationId: ORG_ID, name: "Wooster", type: "business", locale: "fr-BE", userId });
    [s] = await db.select().from(site).where(eq(site.id, created.id)).limit(1);
    console.log(`  created site ${created.slug}`);
  }
  const scope: Scope = { siteId: s!.id };
  console.log(`Wooster build on ${s!.slug} (${s!.id})`);

  const kit = await media(s!.organizationId, s!.id, userId);

  await db
    .update(siteSettings)
    .set({
      metaTitle: "Wooster, armoires réfrigérées et cellules de refroidissement",
      metaDescription: "Armoires réfrigérées, armoire pâtissière Baker 800 et cellules de refroidissement rapide pour restaurants, pâtisseries et hôtels. Distribué en Belgique par HM Froid.",
    })
    .where(eq(siteSettings.siteId, s!.id));

  const [t] = await db.select().from(theme).where(and(eq(theme.siteId, s!.id), eq(theme.isActive, true))).limit(1);
  if (t) {
    const current = await getTheme(scope, t.id);
    const data = {
      ...woosterTheme,
      brand: { ...woosterTheme.brand, logo: kit.logo, logoInverse: kit.logoInverse, ogImage: kit.pass },
    };
    await saveThemeDraft(scope, { id: t.id, data, baseVersion: current.draftVersion });
    await publishTheme(scope, { id: t.id, label: "Wooster: paper, stone, navy, night" });
    console.log("  published theme");
  }

  const groups = await db.select().from(sectionGroup).where(eq(sectionGroup.siteId, s!.id));
  const header = groups.find((g) => g.kind === "header");
  const footer = groups.find((g) => g.kind === "footer");
  if (header) await writeDocument(scope, header.documentId, "header", headerDoc(kit));
  if (footer) await writeDocument(scope, footer.documentId, "footer", footerDoc(kit));

  const templates = await db.select().from(template).where(eq(template.siteId, s!.id));
  const homeTpl = templates.find((x) => x.resourceKind === "home");
  if (!homeTpl) throw new Error("no home template");
  await writeDocument(scope, homeTpl.documentId, "home", homeDoc(kit));

  const existing = await listPages(scope);
  const spec = {
    slug: "confidentialite",
    title: "Politique de confidentialité",
    metaTitle: "Politique de confidentialité",
    metaDescription: "Quelles données le site Wooster collecte, pourquoi, combien de temps elles sont gardées et comment exercer vos droits.",
    doc: privacyDoc(),
  };
  let row = existing.find((x) => x.slug === spec.slug) as { id: string; documentId: string } | undefined;
  if (!row) {
    row = (await createPage(scope, { title: spec.title, slug: spec.slug, metaTitle: spec.metaTitle, metaDescription: spec.metaDescription, data: spec.doc })) as { id: string; documentId: string };
    console.log(`  created /${spec.slug}`);
  } else {
    await updatePage(scope, row.id, { title: spec.title, metaTitle: spec.metaTitle, metaDescription: spec.metaDescription });
  }
  await writeDocument(scope, row.documentId, `page /${spec.slug}`, spec.doc);

  await notifyRevalidate(s!.slug, []).catch((e) => console.warn("  revalidate skipped:", (e as Error).message));
  console.log("done");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
