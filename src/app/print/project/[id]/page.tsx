import { redirect } from "next/navigation";

export default async function PrintProject({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  redirect(`/print/selection?ids=${encodeURIComponent(id)}&view=cards&contacts=${sp.contacts === "1" ? "1" : "0"}${sp.autoprint ? "&autoprint=1" : ""}`);
}
