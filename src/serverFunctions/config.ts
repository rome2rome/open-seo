import { createServerFn } from "@tanstack/react-start";
import { hasSeoDataAccess } from "@/server/lib/provider-access";
import { requireAuthenticatedRead } from "@/serverFunctions/middleware";

export const getSeoApiKeyStatus = createServerFn({ method: "GET" })
  .middleware(requireAuthenticatedRead)
  .handler(async () => {
    const configured = await hasSeoDataAccess();
    return { configured };
  });
