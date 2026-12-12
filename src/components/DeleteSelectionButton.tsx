"use client";
import { deleteSelection } from "@/app/actions";
export default function DeleteSelectionButton({ id }: { id: string }) {
  return (
    <button className="ml-auto text-sm text-red-700 underline" onClick={() => { if (confirm("Удалить подборку?")) deleteSelection(id); }}>
      Удалить
    </button>
  );
}
