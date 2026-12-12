import { prisma } from "@/lib/db";
import type { Viewer } from "@/lib/access";
import type { ProjectFormData } from "@/app/projects/save";
import { fullName } from "@/lib/labels";

export function emptyForm(viewer: Viewer): ProjectFormData {
  return {
    title: "", summary: "", type: "", productKindId: "", industryId: "", eventId: "", resultKind: "", resultText: "",
    yearId: "", status: "", isPublic: false, links: [], topicIds: [], audienceIds: [], keywords: [], technologies: [],
    masterIds: [viewer.id], students: [],
  };
}

export async function formFromProject(id: string): Promise<ProjectFormData | null> {
  const p = await prisma.project.findUnique({
    where: { id },
    include: {
      topics: true, audiences: true, masters: true,
      tags: { include: { tag: true } },
      students: { include: { student: true } },
    },
  });
  if (!p) return null;
  return {
    title: p.title, summary: p.summary, type: p.type, productKindId: p.productKindId, industryId: p.industryId ?? "",
    eventId: p.eventId ?? "", resultKind: p.resultKind ?? "", resultText: p.resultText ?? "", yearId: p.yearId,
    status: p.status, isPublic: p.isPublic, links: p.links,
    topicIds: p.topics.map((t) => t.topicId), audienceIds: p.audiences.map((a) => a.audienceId),
    keywords: p.tags.filter((t) => t.tag.kind === "KEYWORD").map((t) => t.tag.name),
    technologies: p.tags.filter((t) => t.tag.kind === "TECH").map((t) => t.tag.name),
    masterIds: p.masters.map((m) => m.userId),
    students: p.students.map((s) => ({ studentId: s.studentId, label: fullName(s.student), role: s.role })),
  };
}

export async function loadDraft(userId: string, projectId: string | null) {
  const d = await prisma.projectDraft.findFirst({ where: { userId, projectId } });
  return d ? { data: d.data as unknown as ProjectFormData, updatedAt: d.updatedAt.toISOString() } : null;
}
