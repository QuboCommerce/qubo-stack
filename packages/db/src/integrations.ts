import { INTEGRATIONS, type IntegrationConfig, type IntegrationKind } from "@qubo/shared/integrations";
import { and, eq } from "drizzle-orm";
import { siteIntegration } from "../schema/integrations";
import { db } from "./client";
import { openSecret } from "./seal";

export type Integration<K extends IntegrationKind> = {
  config: IntegrationConfig<K>;
  /** Null when the kind has no key, or the saved one can't be opened (the instance secret changed). */
  secret: string | null;
};

/**
 * Settings of an enabled integration, with its key opened. Null when it is off,
 * not set up or no longer valid. Server only: never pass `secret` to a client
 * component or an API response.
 */
export async function getIntegration<K extends IntegrationKind>(siteId: string, kind: K): Promise<Integration<K> | null> {
  const [row] = await db
    .select({ config: siteIntegration.config, secretEnc: siteIntegration.secretEnc })
    .from(siteIntegration)
    .where(and(eq(siteIntegration.siteId, siteId), eq(siteIntegration.kind, kind), eq(siteIntegration.enabled, true)))
    .limit(1);
  const config = row && INTEGRATIONS[kind].config.safeParse(row.config);
  if (!config?.success) return null;
  return { config: config.data as IntegrationConfig<K>, secret: row.secretEnc ? openSecret(row.secretEnc) : null };
}
