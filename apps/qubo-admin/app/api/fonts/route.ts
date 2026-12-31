import { listFonts, uploadFonts } from "@qubo/storage/fonts";
import { maxBytesFor, storageConfigured, toMb, UPLOAD_PROFILES } from "@qubo/storage/server";
import { getTranslations } from "next-intl/server";
import { readOnlyResponse, requireSite } from "@/lib/admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILES = 24;
const MAX_REQUEST_BYTES = MAX_FILES * UPLOAD_PROFILES.fonts.maxBytes.document + 1e6;

/** The organisation's uploaded families (`?site=`). */
export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("site");
  if (!slug) return Response.json({ error: "Missing site." }, { status: 400 });
  const { site } = await requireSite(slug, "read");
  return Response.json({ fonts: await listFonts(site.organizationId) });
}

/** Font upload (multipart: `site`, `files`). Family, weight and style are read from each file. */
export async function POST(req: Request) {
  if (!storageConfigured()) return Response.json({ error: "File storage isn't configured on this instance (STORAGE_DIR or STORAGE_ENDPOINT)." }, { status: 503 });
  const t = await getTranslations("media.upload");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) return Response.json({ error: t("batch", { max: toMb(MAX_REQUEST_BYTES) }) }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const slug = form?.get("site");
  if (!form || typeof slug !== "string" || !slug) return Response.json({ error: "Invalid upload." }, { status: 400 });
  const { site, user } = await requireSite(slug);
  const refused = await readOnlyResponse(site);
  if (refused) return refused;
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length || files.length > MAX_FILES) return Response.json({ error: `Send 1 to ${MAX_FILES} files.` }, { status: 400 });

  const { fonts, problems } = await uploadFonts({
    orgId: site.organizationId,
    userId: user.id,
    files: await Promise.all(files.map(async (f) => ({ filename: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }))),
  });
  const errors = problems.map((p) => t(p.problem, { name: p.filename, max: toMb(maxBytesFor("fonts", p.filename)), types: UPLOAD_PROFILES.fonts.types.join(", ") }));
  return Response.json({ fonts, errors }, { status: fonts.length ? 200 : 400 });
}
