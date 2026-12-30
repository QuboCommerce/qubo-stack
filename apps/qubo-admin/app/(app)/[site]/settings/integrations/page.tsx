import { getTranslations } from "next-intl/server";
import { db } from "@qubo/db/client";
import { siteIntegration } from "@qubo/db/schema";
import { INTEGRATION_KINDS, INTEGRATIONS, integrationFields } from "@qubo/shared/integrations";
import { eq } from "drizzle-orm";
import { IntegrationForm } from "@/components/settings/integration-form";
import { ReadOnlyNote, canManage } from "@/components/settings/read-only-note";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsPage } from "@/components/settings/settings-page";
import { requireSite } from "@/lib/admin";

export default async function IntegrationSettings({ params }: { params: Promise<{ site: string }> }) {
  const t = await getTranslations("settings.integrations");
  const { site: slug } = await params;
  const { site, siteId } = await requireSite(slug, "read");
  const readOnly = !canManage(site.memberRole);
  // The sealed key is left out on purpose: only its hint may reach the form.
  const rows = await db
    .select({
      kind: siteIntegration.kind,
      config: siteIntegration.config,
      secretHint: siteIntegration.secretHint,
      enabled: siteIntegration.enabled,
      updatedAt: siteIntegration.updatedAt,
    })
    .from(siteIntegration)
    .where(eq(siteIntegration.siteId, siteId));

  return (
    <SettingsPage site={site.slug} title={t("title")} description={t("description")}>
      {readOnly && <ReadOnlyNote />}
      <div className="space-y-6 @min-[72rem]:space-y-10">
        {INTEGRATION_KINDS.map((kind) => {
          const { label, secret } = INTEGRATIONS[kind];
          const row = rows.find((r) => r.kind === kind);
          return (
            <SettingsGroup key={kind} title={label} description={t(`kinds.${kind}.description`)}>
              <IntegrationForm
                site={site.slug}
                kind={kind}
                label={label}
                secret={secret}
                fields={integrationFields(kind)}
                readOnly={readOnly}
                saved={row ? { config: row.config, secretHint: row.secretHint, enabled: row.enabled, version: row.updatedAt.toISOString() } : null}
              />
            </SettingsGroup>
          );
        })}
      </div>
    </SettingsPage>
  );
}
