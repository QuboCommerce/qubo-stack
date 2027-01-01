import "server-only";

import type { Access } from "@qubo/portal-client";
import { getTranslations } from "next-intl/server";

/** Why no further screen fits, naming the plan the way the Portal page does. */
export async function screenLimitMessage(access: Access, limit: number) {
  const [t, plans] = await Promise.all([getTranslations("screens"), getTranslations("portal.plans")]);
  const { plan } = access.entitlements;
  return t("limit", { plan: plans.has(plan) ? plans(plan) : plan, count: limit });
}
