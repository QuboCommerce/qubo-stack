import { uploadAsset, type MediaItem } from "@qubo/storage/media";
import { isLargeVideo, MAX_VIDEO_BYTES, maxBytesFor, storageConfigured, toMb, UPLOAD_PROFILES } from "@qubo/storage/server";
import { getTranslations } from "next-intl/server";
import { readOnlyResponse, requireSite } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILES = 20;
/** Whole request: one video of the largest size plus the form around it. The body is buffered, so keep it bounded. */
const MAX_REQUEST_BYTES = MAX_VIDEO_BYTES + 1e6;

/**
 * Media upload (multipart: `site`, `scope` = site|shared, `files`). A file whose
 * bytes are already in the library returns the existing item (listed in `notes`). A route
 * handler, not a server action: actions cap bodies at 1 MB.
 */
export async function POST(req: Request) {
  if (!storageConfigured()) return Response.json({ error: "File storage isn't configured on this instance (STORAGE_DIR or STORAGE_ENDPOINT)." }, { status: 503 });
  const t = await getTranslations("media.upload");
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_REQUEST_BYTES) return Response.json({ error: t("batch", { max: toMb(MAX_VIDEO_BYTES) }) }, { status: 413 });

  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "Invalid upload." }, { status: 400 });
  const slug = form.get("site");
  if (typeof slug !== "string" || !slug) return Response.json({ error: "Missing site." }, { status: 400 });
  const { site, user } = await requireSite(slug);
  const refused = await readOnlyResponse(site);
  if (refused) return refused;
  const shared = form.get("scope") === "shared";
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) return Response.json({ error: "No files." }, { status: 400 });
  if (files.length > MAX_FILES) return Response.json({ error: `Up to ${MAX_FILES} files at once.` }, { status: 400 });

  const items: MediaItem[] = [];
  const errors: string[] = [];
  const notes: string[] = [];
  for (const file of files) {
    const res = await uploadAsset({
      orgId: site.organizationId,
      siteId: shared ? null : site.id,
      userId: user.id,
      filename: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    if (!res.ok) errors.push(t(res.problem, { name: file.name, max: toMb(maxBytesFor("media", file.name)), types: UPLOAD_PROFILES.media.types.join(", ") }));
    else {
      items.push(res.item);
      if (res.duplicate) notes.push(`${file.name} was already in the library as ${res.item.filename}, so that file is used.`);
      if (isLargeVideo(res.item.kind, res.item.size)) notes.push(t("largeVideo", { name: file.name, size: toMb(res.item.size) }));
    }
  }
  return Response.json({ items, errors, notes }, { status: items.length ? 200 : 400 });
}
