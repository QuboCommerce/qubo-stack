import { BlogPage, blogMetadata } from "@/lib/blog-page";

type Props = { params: Promise<{ site: string }> };

export const generateMetadata = async ({ params }: Props) => blogMetadata((await params).site, 1);

export default async function Page({ params }: Props) {
  return <BlogPage site={(await params).site} number={1} />;
}
