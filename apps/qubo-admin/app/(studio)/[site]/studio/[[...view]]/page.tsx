import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { audienceOfRole, ensureSectionGroup, getDocument, getTheme, isStudioError, resolveView, viewIndex } from "@qubo/studio";
import { ThemeSchema, type Theme } from "@qubo/stylekit";
import { requireSite } from "@/lib/admin";
import { getActiveTheme } from "@/lib/queries";
import { siteMeta } from "@/lib/studio";
import { StudioEditor } from "@/components/studio/studio-editor";
import { LiveEvents } from "@/components/live-events";

type Params = { site: string; view?: string[] };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { site } = await params;
  const { site: current } = await requireSite(site);
  return { title: current.name };
}

export default async function StudioPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ doc?: string }> }) {
  const [{ site: slug, view: segments = [] }, { doc: docId }] = await Promise.all([params, searchParams]);
  const { user, site, siteId } = await requireSite(slug);
  const scope = { siteId, userId: user.id };

  const index = await viewIndex(scope);
  // A locked site is read only, so a group it never had cannot be created there.
  if (site.locked) index.sectionGroups = index.sectionGroups.filter((g) => g.documentId);
  // `?doc=<documentId>` (storefront Edit pen) → that document's view.
  if (typeof docId === "string" && docId) {
    const entry = [...index.groups.flatMap((g) => g.entries), ...index.sectionGroups].find((e) => e.documentId === docId);
    if (entry) redirect(`/${slug}/studio/${entry.key.split(":").map(encodeURIComponent).join("/")}`);
  }
  const key = segments.length === 2 ? `${segments[0]}:${segments[1]}` : segments.length === 0 ? index.groups[0]?.entries[0]?.key : null;
  if (!key) notFound();

  const view = await resolveView(scope, key).catch((e) => {
    if (isStudioError(e)) notFound();
    throw e;
  });
  if (!view.documentId) {
    if (site.locked || view.key !== "group:overlay") notFound();
    view.documentId = await ensureSectionGroup(scope, "overlay");
  }
  const [doc, themeRow] = await Promise.all([getDocument(scope, view.documentId), getActiveTheme(siteId)]);

  // Studio previews the theme draft, so theme edits show up before they go live.
  const parsed = ThemeSchema.safeParse(themeRow?.draft);
  const theme: Theme | null = parsed.success ? parsed.data : ((themeRow?.published as Theme | null) ?? null);
  const themeView = themeRow && parsed.success ? await getTheme(scope, themeRow.id) : null;

  return (
    <LiveEvents siteId={siteId} userId={user.id} sessionId={user.sessionId}>
    <StudioEditor
      key={view.key}
      site={{ ...siteMeta(site), slug: site.slug }}
      index={index}
      view={view}
      document={{
        id: doc.id,
        data: doc.draft,
        version: doc.draftVersion,
        hasUnpublishedChanges: doc.hasUnpublishedChanges,
      }}
      theme={theme}
      themeRecord={
        themeView && parsed.success
          ? {
              id: themeView.id,
              version: themeView.draftVersion,
              hasUnpublishedChanges: themeView.hasUnpublishedChanges,
              publishedAt: themeView.publishedAt?.toISOString() ?? null,
              data: parsed.data,
            }
          : null
      }
      audience={audienceOfRole(user.role)}
      canPublish={!site.locked && (site.memberRole === "OWNER" || site.memberRole === "ADMIN")}
      readOnly={site.locked}
      locale={site.locale}
    />
    </LiveEvents>
  );
}
