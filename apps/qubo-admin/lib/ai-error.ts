import { AiError, type AiErrorCode } from "@qubo/ai/server";
import { getTranslations } from "next-intl/server";

/** Codes where the provider's own words help; for the others the translated sentence says it all. */
const WITH_DETAIL = new Set<AiErrorCode>(["access", "model", "address", "credit", "rate_limit", "too_long", "outage", "provider", "network"]);

/** An AI failure in the reader's language. Other errors are thrown by our own actions and already translated. */
export async function aiErrorMessage(e: unknown) {
  const t = await getTranslations("studio.ai");
  if (!(e instanceof AiError)) return e instanceof Error ? e.message : t("generic");
  const text = t(`errors.${e.code}`);
  return e.detail && WITH_DETAIL.has(e.code) ? `${text} ${t("errorDetail", { detail: e.detail })}` : text;
}
