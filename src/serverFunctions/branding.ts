import { createServerFn } from "@tanstack/react-start";
import { requireOrgPermission } from "@/server/auth/org-gate";
import {
  REPORT_BRANDING_ENV,
  resolveReportBranding,
} from "@/server/features/reports/branding";
import { requireAuthenticatedContext } from "@/serverFunctions/middleware";

// White-label branding is an organization-admin concern: SearchAtlas sells it
// on Pro/Agency plans (docs/searchatlas/feature-map.md). v1 has no branding
// table — that would be a database migration — so the deployment environment
// is the only writable source and this read exposes the effective brand to
// the settings screen. Owners and admins only, like renaming the organization.
export const getBrandingSettings = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedContext)
  .handler(async ({ context }) => {
    requireOrgPermission(context, { organization: ["update"] });
    return {
      branding: await resolveReportBranding(),
      env: REPORT_BRANDING_ENV,
    };
  });
