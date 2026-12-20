import { requireViewer } from "@/lib/access";
import { parseSearchParams, runSearch } from "@/lib/search";
import { loadListCards } from "@/lib/projects";
import { loadDictionaries, selectionTitle } from "@/lib/dictionaries";
import { aiEnabled, aiSearch } from "@/lib/ai";
import { prisma } from "@/lib/db";
import ProjectsBrowser from "@/components/ProjectsBrowser";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 30;

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer();
  const raw = await searchParams;
  const params = parseSearchParams(raw);
  const ai = aiEnabled();
  if (!ai) params.ai = false;
  const [dict, outcome, saved] = await Promise.all([
    loadDictionaries(),
    runSearch(params, { aiSearch: ai ? aiSearch : undefined }),
    prisma.savedSelection.findMany({ orderBy: { createdAt: "desc" }, take: 20, include: { createdBy: { select: { name: true } } } }),
  ]);
  const pages = Math.max(1, Math.ceil(outcome.total / PAGE_SIZE));
  const page = Math.min(params.page, pages);
  const pageIds = outcome.ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const cards = await loadListCards(pageIds);

  return (
    <ProjectsBrowser
      params={{ ...params, page }}
      dict={dict}
      facets={outcome.facets}
      cards={cards}
      allIds={outcome.ids}
      total={outcome.total}
      pages={pages}
      reasons={outcome.reasons}
      aiEnabled={ai}
      aiFailed={outcome.aiFailed}
      corrected={outcome.corrected}
      partial={outcome.partial}
      isAdmin={viewer.role === "ADMIN"}
      defaultTitle={selectionTitle(dict, params)}
      saved={saved.map((s) => ({ id: s.id, name: s.name, query: s.query, author: s.createdBy.name }))}
    />
  );
}
