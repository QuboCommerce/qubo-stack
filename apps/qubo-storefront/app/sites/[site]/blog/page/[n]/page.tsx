import { permanentRedirect } from "next/navigation";
import { BlogPage, blogMetadata } from "@/lib/blog-page";
import { getStorefront, hostFromParam } from "@/lib/site";

type Props = { params: Promise<{ site: string; n: string }> };

/** Only plain numbers: `/blog/page/02` or `/blog/page/2.0` would be the same page at another address. */
const pageNumber = (n: string) => (/^[1-9]\d{0,4}$/.test(n) ? Number(n) : NaN);

export async function generateMetadata({ params }: Props) {
  const { site, n } = await params;
  return blogMetadata(site, pageNumber(n));
}

export default async function Page({ params }: Props) {
  const { site, n } = await params;
  if (n === "1") permanentRedirect(`${(await getStorefront(hostFromParam(site)))?.basePath ?? ""}/blog`);
  return <BlogPage site={site} number={pageNumber(n)} />;
}
