"use client";

import { useState } from "react";
import { DataSchemaSchema, type DataSchema } from "../../schemas/inputs";

type Row = { table: string; column: string; type: string };
const empty: Row = { table: "", column: "", type: "" };
const identifier = /^[a-zA-Z_][a-zA-Z_0-9]*$/;
const tablePath = /^(?:[a-zA-Z_][a-zA-Z_0-9-]*\.){0,2}[a-zA-Z_][a-zA-Z_0-9]*$/;

export default function SchemaEditor({ schema, apply }: { schema?: DataSchema; apply: (schema?: DataSchema) => void }) {
  const [rows, setRows] = useState<Row[]>([{ ...empty }]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  function saveRows() {
    const tables = new Map<string, DataSchema["tables"][number]>();
    for (const row of rows) {
      const { table, column, type } = Object.fromEntries(Object.entries(row).map(([key, value]) => [key, value.trim()]));
      if (!tablePath.test(table) || !identifier.test(column)) {
        setError("מלאו שם טבלה ושם עמודה תקינים. שם טבלה יכול לכלול פרויקט ומאגר נתונים.");
        return;
      }
      const entry = tables.get(table) ?? { id: `table-${tables.size + 1}`, name: table, columns: [], keys: [] };
      if (entry.columns.some(item => item.name.toLowerCase() === column.toLowerCase())) {
        setError("כל עמודה יכולה להופיע פעם אחת בטבלה.");
        return;
      }
      entry.columns.push({ id: `column-${entry.columns.length + 1}`, name: column, ...(type ? { type } : {}) });
      tables.set(table, entry);
    }
    apply({ id: "user-schema", origin: "supplied", evidence: "מטא־דאטה שהוזן על ידי המשתמש", tables: [...tables.values()], relationships: [] });
  }

  async function readFile(file: File) {
    try {
      if (file.size > 64_000) throw new Error();
      const parsed = DataSchemaSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw new Error();
      apply(parsed.data);
    } catch { setError("נדרש קובץ JSON תקין לפי חוזה הסכימה, עד 64 ק״ב."); }
  }

  return <div className="modal-body">
    <p>הזינו מטא־דאטה של הטבלאות והשדות. בזמן הניתוח הסכימה נשלחת עם השאלה לספק המודל.</p>
    {schema && <section className="card source-card">
      <h3>הסכימה שנבחרה</h3>
      <label className="field">חיפוש טבלה או עמודה<input dir="auto" value={search} onChange={event => setSearch(event.target.value)} /></label>
      {schema.tables.filter(table => [table.name, ...table.columns.map(column => column.name)].some(name => name.toLowerCase().includes(search.toLowerCase()))).map(table =>
        <details key={table.id}><summary><bdi dir="ltr">{table.name}</bdi> · {table.columns.length} עמודות</summary>
          {table.columns.map(column => <div className="schema-field" key={column.id}><code dir="ltr">{column.name} {column.type}</code></div>)}
        </details>)}
      <button onClick={() => apply()}>הסרת הסכימה</button>
    </section>}
    <h3>הגדרת טבלאות ושדות</h3>
    {rows.map((row, index) => <div className="alpha-schema-row" key={index}>
      {(["table", "column", "type"] as const).map((key, i) => <label className="field" key={key}>{["טבלה", "עמודה", "סוג (רשות)"][i]}
        <input dir="ltr" maxLength={180} value={row[key]} onChange={event => setRows(rows.map((item, n) => n === index ? { ...item, [key]: event.target.value } : item))} />
      </label>)}
      <button disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, n) => n !== index))} aria-label={`הסרת שדה ${index + 1}`}>×</button>
    </div>)}
    <div className="chips"><button disabled={rows.length >= 60} onClick={() => setRows([...rows, { ...empty, table: rows.at(-1)?.table ?? "" }])}>הוספת שדה</button>
      <button className="primary" onClick={saveRows}>בחירת הסכימה</button></div>
    <label className="field">ייבוא חוזה סכימה בקובץ JSON<input type="file" accept=".json,application/json" onChange={event => { const file = event.target.files?.[0]; if (file) void readFile(file); }} /></label>
    {error && <p className="notice danger" role="alert">{error}</p>}
  </div>;
}
