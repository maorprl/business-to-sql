"use client";

import { useState, type FormEvent } from "react";
import { demo, noSource, type Source } from "./demo";

export default function Sources({ sources, active, choose, save, close }: {
  sources: Source[]; active: string; choose: (id: string) => void;
  save: (source: Source) => void; close: () => void;
}) {
  const [view, setView] = useState(active);
  const [filter, setFilter] = useState("");
  const [mode, setMode] = useState("");
  const [table, setTable] = useState("");
  const [name, setName] = useState("");
  const [fields, setFields] = useState([["", "STRING"]]);
  const [error, setError] = useState("");
  const [restricted, setRestricted] = useState<string[]>([]);
  const source = sources.find(item => item.id === view) ?? noSource;
  const stamp = () => new Date().toISOString();

  function create(event: FormEvent) {
    event.preventDefault();
    const identifier = /^[a-zA-Z_][a-zA-Z_0-9]*$/;
    if (!name.trim() || !identifier.test(table) || fields.some(([field]) => !identifier.test(field)) ||
      new Set(fields.map(([field]) => field.toLowerCase())).size !== fields.length) {
      setError("יש להזין שם מקור ומזהי טבלה ושדות ייחודיים באנגלית, ללא רווחים.");
      return;
    }
    add({ [table]: fields }, "הגדרה ידנית");
  }

  function add(tables: Source["tables"], kind: string, title = name.trim()) {
    const id = crypto.randomUUID();
    save({ id, name: title, kind, tables, updated: stamp() });
    setView(id);
    setRestricted([]);
    setMode("");
    setError("");
  }

  async function importSchema(file: File) {
    try {
      if (file.size > 100_000) throw new Error();
      const rows = (await file.text()).trim().split(/\r?\n/);
      if (rows.shift()?.trim() !== "table,column,type") throw new Error();
      const tables: Source["tables"] = Object.create(null);
      for (const row of rows) {
        const [table, column, type, extra] = row.split(",").map(value => value.trim());
        if (!table || !column || !type || extra !== undefined ||
          ![table, column, type].every(value => /^[a-zA-Z_][a-zA-Z_0-9]*$/.test(value))) throw new Error();
        const columns = tables[table] ??= [];
        if (columns.some(([field]) => field.toLowerCase() === column.toLowerCase())) throw new Error();
        columns.push([column, type]);
      }
      if (!Object.keys(tables).length) throw new Error();
      add(tables, "קובץ סכימה", file.name);
    } catch {
      setError("לא ניתן לקרוא את הסכימה. נדרש קובץ CSV עם הכותרות המוצגות ושמות שדות ייחודיים.");
    }
  }

  return <>
    <header className="panel-head"><h2>מקורות נתונים</h2><button onClick={close} autoFocus>סגירה</button></header>
    <div className="modal-body">
      <div className="chips" aria-label="מקורות זמינים">
        {sources.map(item => <button key={item.id} aria-pressed={view === item.id} onClick={() => { setView(item.id); setFilter(""); setRestricted([]); setMode(""); }}>{item.name}</button>)}
      </div>
      <section className="card source-card">
        <div className="split"><div><h3>{source.name}</h3><small>{source.kind} · {source.updated ? new Date(source.updated).toLocaleString("he-IL") : "נתוני הדגמה קבועים"}</small></div>
          {Object.keys(source.tables).length > 0 && <button onClick={() => save({ ...source, updated: stamp() })}>רענון מקומי</button>}</div>
        {view !== "none" && <>
          <label className="field">חיפוש בטבלאות ובשדות<input value={filter} onChange={event => setFilter(event.target.value)} placeholder="לדוגמה customer_id" /></label>
          {Object.entries(source.tables).filter(([key, columns]) => key.toLowerCase().includes(filter.toLowerCase()) || columns.some(row => row.join(" ").toLowerCase().includes(filter.toLowerCase()))).map(([key, columns]) =>
            <details key={key} open={filter ? true : undefined}>
              <summary><bdi>{key}</bdi> <small>{columns.length} שדות</small></summary>
              <label className="check"><input type="checkbox" checked={restricted.includes(key)} onChange={event => setRestricted(event.target.checked ? [...restricted, key] : restricted.filter(item => item !== key))} /> הכללה בהגבלת הטבלאות</label>
              {columns.filter(row => !filter || key.includes(filter.toLowerCase()) || row.join(" ").toLowerCase().includes(filter.toLowerCase())).map(([field, type, description]) => <div className="schema-field" key={field}><code dir="ltr">{field} · {type}</code><small>{description}</small></div>)}
            </details>)}
          {!Object.entries(source.tables).some(([key, columns]) => [key, ...columns.flat()].some(value => value.toLowerCase().includes(filter.toLowerCase()))) && <p>לא נמצאו טבלאות או שדות.</p>}
        </>}
        <button className="primary" onClick={() => {
          if (restricted.length) {
            const id = crypto.randomUUID();
            save({ ...source, id, name: source.name + " (טבלאות נבחרות)", tables: Object.fromEntries(restricted.map(key => [key, source.tables[key]])) });
            choose(id);
          } else choose(view);
        }}>{restricted.length ? "בחירה עם הטבלאות שסומנו" : "בחירה לשיחה"}</button>
      </section>
      <h3>הוספת מקור</h3>
      <div className="chips">{[["bigquery", "הדמיית BigQuery"], ["file", "קובץ סכימה"], ["manual", "הגדרה ידנית"]].map(([id, title]) =>
        <button aria-pressed={mode === id} key={id} onClick={() => { setMode(id); setError(""); }}>{title}</button>)}</div>
      {mode === "bigquery" && <div className="card"><p>ייבוא מטא־דאטה סינתטי בהדמיה. חיבור למסד הנתונים כבוי.</p><button onClick={() => add(demo.tables, demo.kind, "מסחר מקוון · מקור נוסף")}>ייבוא סכימת הדגמה</button> <button onClick={() => setError("ייבוא המטא־דאטה נכשל בהדמיה. אפשר להמשיך ללא מקור.")}>הדמיית תקלה בחיבור</button></div>}
      {mode === "file" && <label className="field">קובץ CSV מקומי עם כותרת <code dir="ltr">table,column,type</code><input type="file" accept=".csv,text/csv" onChange={event => { const file = event.target.files?.[0]; if (file) void importSchema(file); }} /></label>}
      {mode === "manual" && <form className="card" onSubmit={create}>
        <label className="field">שם מקור<input value={name} onChange={event => setName(event.target.value)} required /></label>
        <label className="field">שם הטבלה<input value={table} dir="ltr" onChange={event => setTable(event.target.value)} required /></label>
        {fields.map(([field, type], index) => <div className="field-pair" key={index}>
          <label>שם השדה<input dir="ltr" value={field} onChange={event => setFields(fields.map((row, i) => i === index ? [event.target.value, type] : row))} required /></label>
          <label>סוג<select value={type} dir="ltr" onChange={event => setFields(fields.map((row, i) => i === index ? [field, event.target.value] : row))}>{["STRING", "INT64", "NUMERIC", "DATE", "BOOL"].map(value => <option key={value}>{value}</option>)}</select></label>
        </div>)}
        <div className="chips"><button type="button" onClick={() => setFields([...fields, ["", "STRING"]])}>הוספת שדה</button><button className="primary">שמירה</button></div>
      </form>}
      {error && <div className="notice warn" role="alert">{error} {mode === "bigquery" && <button onClick={() => choose("none")}>המשך ללא מקור</button>}</div>}
    </div>
  </>;
}
