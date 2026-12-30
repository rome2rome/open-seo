import { queryOptions, useQuery } from "@tanstack/react-query";
import { organizationContextQueryOptions } from "@/client/features/team/organizationQueries";
import { hasOrgPermission } from "@/lib/org-permissions";
import { getBrandingSettings } from "@/serverFunctions/branding";
import { Row, Section } from "./optic/layout";

const brandingQueryOptions = () =>
  queryOptions({
    queryKey: ["branding"],
    queryFn: () => getBrandingSettings(),
  });

/**
 * White-label branding, read-only for now. SearchAtlas gates white-label
 * reporting to Pro/Agency (docs/searchatlas/feature-map.md), so the section is
 * for owners and admins. v1 has no branding table: the values come from the
 * deployment's APP_TITLE, APP_LOGO_URL and APP_ACCENT and say so.
 */
export function BrandingSettings() {
  const org = useQuery(organizationContextQueryOptions());
  const allowed = Boolean(
    org.data && hasOrgPermission(org.data.role, { organization: ["update"] }),
  );
  const branding = useQuery({
    ...brandingQueryOptions(),
    enabled: allowed,
  });
  // Members see no branding controls at all; the server refuses them anyway.
  if (!allowed) return null;
  const brand = branding.data?.branding;
  const env = branding.data?.env;

  return (
    <Section
      title="Branding"
      description="White-label name, logo and accent on report share pages and their social images. Set them with environment variables on this deployment; editing here is planned."
    >
      <Row
        label="Product title"
        description={`Shown in page titles and preview tags. Set ${env?.title ?? "APP_TITLE"}.`}
      >
        <span className="o-ws-faint">
          {brand ? brand.title : <span className="o-ghost">Loading…</span>}
        </span>
      </Row>
      <Row
        label="Logo URL"
        description={`An https URL or a path on this site. Set ${env?.logoUrl ?? "APP_LOGO_URL"}.`}
      >
        <span className="o-ws-faint">
          {brand ? (
            (brand.logoUrl ?? "Stock OpenSEO logo")
          ) : (
            <span className="o-ghost">Loading…</span>
          )}
        </span>
      </Row>
      <Row
        label="Accent colour"
        description={`The share page's primary colour and the social image bar. Set ${env?.accent ?? "APP_ACCENT"}.`}
      >
        {brand ? (
          <span
            className="o-ws-faint"
            style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
          >
            <span
              aria-hidden
              style={{
                width: 16,
                height: 16,
                borderRadius: 4,
                background: brand.accent,
                border: "1px solid var(--border, currentColor)",
              }}
            />
            <code>{brand.accent}</code>
          </span>
        ) : (
          <span className="o-ghost">Loading…</span>
        )}
      </Row>
    </Section>
  );
}
