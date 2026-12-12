import { notFound } from "next/navigation";
import { requireViewer, canEditProject } from "@/lib/access";
import { loadDictionaries } from "@/lib/dictionaries";
import { aiEnabled } from "@/lib/ai";
import { formFromProject, loadDraft } from "@/lib/projectForm";
import ProjectForm from "@/components/ProjectForm";

export const dynamic = "force-dynamic";

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireViewer();
  if (!(await canEditProject(viewer, id))) {
    return (
      <div className="card">
        <h1>Нет доступа</h1>
        <p className="mt-2">Изменять проект могут только его мастера и администратор.</p>
      </div>
    );
  }
  const [dict, initial, draft] = await Promise.all([loadDictionaries(), formFromProject(id), loadDraft(viewer.id, id)]);
  if (!initial) notFound();
  return <ProjectForm projectId={id} initial={initial} draft={draft} dict={dict} aiEnabled={aiEnabled()} isAdmin={viewer.role === "ADMIN"} viewerId={viewer.id} />;
}
