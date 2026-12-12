import type { ExportData } from "@/lib/exportData";
import type { FullProject } from "@/lib/projects";
import { cardFields, contactLine, mastersLine, studentRole, subtitleLine, tableColumns, tableRow } from "@/lib/exportData";

function Card({ p, d }: { p: FullProject; d: ExportData }) {
  return (
    <article className="pcard" data-testid="print-card">
      <header className="pcard-head">
        <span>{d.lyceum}</span>
        <span>Карточка проекта</span>
        <span>{d.date}</span>
      </header>
      <h1 className="pcard-title">{p.title}</h1>
      <p className="pcard-sub">{subtitleLine(p)}</p>
      <dl className="pcard-fields">
        {cardFields(p).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <h2>Описание</h2>
      <p className="pcard-desc">{p.summary}</p>
      {p.students.length > 0 && (
        <>
          <h2>Студенты</h2>
          <table className="ptable">
            <thead>
              <tr>
                <th>ФИО</th>
                <th>Роль</th>
                <th>Группа, выпуск</th>
                {d.showContacts && <th>Контакты</th>}
              </tr>
            </thead>
            <tbody>
              {p.students.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{studentRole(s)}</td>
                  <td>{s.group}, {s.gradYear}</td>
                  {d.showContacts && <td>{contactLine(s) || "—"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <footer className="pcard-sign" data-testid="print-signature">
        Мастер: ____________________ / {mastersLine(p)}
      </footer>
    </article>
  );
}

export default function PrintDocument({ d }: { d: ExportData }) {
  const landscape = d.view === "table";
  const cols = tableColumns(d.showContacts);
  let n = 0;
  return (
    <div className={`print-doc ${landscape ? "landscape" : "portrait"}`} data-testid="print-doc">
      <style>{`@page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: ${landscape ? "10mm" : "12mm 14mm"}; }`}</style>
      {d.view === "cards" ? (
        d.projects.map((p) => <Card key={p.id} p={p} d={d} />)
      ) : (
        <>
          <header className="ptable-head">
            <div>
              <div className="ptable-lyceum">{d.lyceum}</div>
              <h1>{d.title}</h1>
            </div>
            <div>{d.date} · всего проектов: {d.projects.length}</div>
          </header>
          <table className="ptable ptable-main" data-testid="print-table">
            <colgroup>
              {(d.showContacts ? [3, 14, 9, 12, 7, 16, 14, 10, 15] : [3, 17, 9, 14, 7, 20, 18, 12]).map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}
            </colgroup>
            <thead>
              <tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {d.groups.map((g) => [
                g.name ? (
                  <tr key={`g-${g.name}`} className="pgroup" data-testid="print-group">
                    <td colSpan={cols.length}>{g.name} ({g.projects.length})</td>
                  </tr>
                ) : null,
                ...g.projects.map((p) => (
                  <tr key={`${g.name}-${p.id}`} data-testid="print-row">
                    {tableRow(p, ++n, d.showContacts).map((c, i) => <td key={i} className={i === 4 ? "nowrap" : undefined}>{c}</td>)}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </>
      )}
      {!d.projects.length && <p>Проектов не найдено.</p>}
    </div>
  );
}
