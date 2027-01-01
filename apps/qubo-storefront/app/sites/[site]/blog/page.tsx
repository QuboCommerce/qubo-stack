import { BlogPage, blogMetadata, categoryParam } from "@/lib/blog-page";

type Props = { params: Promise<{ site: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const generateMetadata = async ({ params, searchParams }: Props) => blogMetadata((await params).site, 1, categoryParam(await searchParams));

export default async function Page({ params, searchParams }: Props) {
  return <BlogPage site={(await params).site} number={1} category={categoryParam(await searchParams)} />;
}
