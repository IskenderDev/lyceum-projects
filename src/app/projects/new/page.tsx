import { requireViewer } from "@/lib/access";
import { loadDictionaries } from "@/lib/dictionaries";
import { aiEnabled } from "@/lib/ai";
import { emptyForm, loadDraft } from "@/lib/projectForm";
import ProjectForm from "@/components/ProjectForm";

export const dynamic = "force-dynamic";

export default async function NewProjectPage() {
  const viewer = await requireViewer();
  const [dict, draft] = await Promise.all([loadDictionaries(), loadDraft(viewer.id, null)]);
  return (
    <ProjectForm projectId={null} initial={emptyForm(viewer)} draft={draft} dict={dict} aiEnabled={aiEnabled()} isAdmin={viewer.role === "ADMIN"} viewerId={viewer.id} />
  );
}
