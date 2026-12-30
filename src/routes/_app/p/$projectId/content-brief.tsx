import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ContentBriefView } from "@/client/features/content/ContentBriefView";
import { pageHead } from "@/client/lib/pageHead";

const contentBriefSearchSchema = z.object({
  q: z.string().max(300).optional().catch(undefined),
  locale: z.string().max(64).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/p/$projectId/content-brief")({
  head: () => pageHead("Content Brief"),
  validateSearch: contentBriefSearchSchema,
  component: ContentBriefRoute,
});

function ContentBriefRoute() {
  const { projectId } = Route.useParams();
  const { q, locale } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const keyword = q ?? "";
  const localeValue = locale ?? "";
  return (
    <ContentBriefView
      // A new keyword or locale is a new brief: reset the form and article.
      key={`${projectId}:${keyword}:${localeValue}`}
      projectId={projectId}
      keyword={keyword}
      locale={localeValue}
      onSearch={(nextKeyword, nextLocale) => {
        void navigate({
          search: {
            q: nextKeyword || undefined,
            locale: nextLocale || undefined,
          },
          replace: true,
        });
      }}
    />
  );
}
