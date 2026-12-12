import { requireAdmin } from "@/lib/access";
import AdminNav from "@/components/AdminNav";
import ImportForm from "@/components/ImportForm";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  await requireAdmin();
  return (
    <div className="space-y-4">
      <AdminNav active="/admin/import" />
      <section className="card space-y-3 text-sm">
        <h2>Загрузить проекты из файла</h2>
        <p>Подходит файл Excel по шаблону или JSON. Новые студенты, у которых совпадают фамилия, имя и год выпуска с уже существующими, не дублируются. Если тематики, мероприятия или вида продукта нет в справочнике, он добавится сам, и это будет видно в отчёте.</p>
        <p><a className="link" href="/api/admin/import-template">Скачать шаблон Excel</a> · формат JSON описан в README (раздел «Импорт»).</p>
        <ImportForm />
      </section>
    </div>
  );
}
