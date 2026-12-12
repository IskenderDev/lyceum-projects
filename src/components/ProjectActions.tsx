"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { archiveProject, deleteProject } from "@/app/projects/actions";
import ExportDialog from "@/components/ExportDialog";

export default function ProjectActions({ id, canEdit, isAdmin, archived, title }: { id: string; canEdit: boolean; isAdmin: boolean; archived: boolean; title: string }) {
  const [pending, start] = useTransition();
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <div className="flex flex-wrap gap-2 print:hidden" data-testid="project-actions">
      {canEdit && <Link className="btn-primary" href={`/projects/${id}/edit`} data-testid="edit-project">Изменить</Link>}
      <button className="btn" onClick={() => setExportOpen(true)} data-testid="print-project">Печать / PDF</button>
      <a className="btn" href={`/api/export?ids=${id}&view=cards&format=docx&contacts=0`} data-testid="word-project">Скачать Word</a>
      {canEdit && (
        <button className="btn" disabled={pending} onClick={() => start(() => archiveProject(id, !archived))} data-testid={archived ? "unarchive-project" : "archive-project"}>
          {archived ? "Вернуть из архива" : "В архив"}
        </button>
      )}
      {isAdmin &&
        (confirmDelete ? (
          <span className="flex items-center gap-2 text-sm">
            Удалить навсегда?
            <button className="btn-danger" onClick={() => start(() => deleteProject(id))} data-testid="confirm-delete">Да, удалить</button>
            <button className="btn" onClick={() => setConfirmDelete(false)}>Отмена</button>
          </span>
        ) : (
          <button className="btn-danger" onClick={() => setConfirmDelete(true)} data-testid="delete-project">Удалить полностью</button>
        ))}
      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} query="" count={1} defaultTitle={title} isAdmin={isAdmin} projectId={id} />}
    </div>
  );
}
