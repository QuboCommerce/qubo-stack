import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";

export function PostStatusBadge({ live }: { live: boolean }) {
  const t = useTranslations("blog.status");
  return live ? <Badge className="border-transparent bg-success/15 text-success">{t("published")}</Badge> : <Badge variant="secondary">{t("draft")}</Badge>;
}
