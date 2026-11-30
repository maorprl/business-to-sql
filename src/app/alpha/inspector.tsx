"use client";

import { useState, type KeyboardEvent } from "react";
import { stages } from "../../components/analysis-stages";
import type { AnalysisState, VisualExplanation } from "../../schemas";

const tabs = ["ניתוח", "החלטות", "SQL", "המחשות"];
const statusNames: Record<string, string> = {
  known: "ידוע", derived: "נגזר", assumption: "הנחה", missing: "חסר", "not-applicable": "לא רלוונטי",
  recognized: "זוהתה", "not-matched": "לא התאימה", undetermined: "טרם הוכרע", "coverage-gap": "פער כיסוי",
  selected: "נבחרה", "open-preference": "העדפה פתוחה", blocked: "חסומה", applicable: "ישימה", "not-applicable-alt": "אינה ישימה",
};
const fieldNames: Record<string, string> = {
  name: "שם", meaning: "משמעות", grain: "יחידת רשומה", population: "אוכלוסייה", type: "סוג",
  expression: "ביטוי", level: "רמה", role: "תפקיד", purpose: "מטרה", requiredData: "שדות נדרשים",
  status: "מצב", value: "ערך", description: "תיאור", reason: "נימוק", evidence: "בסיס",
  limit: "הגבלה", ordering: "מיון", sourceId: "מקור", sourceIds: "מקורות", tableId: "טבלה",
  condition: "תנאי", cardinality: "קרדינליות", fromSourceId: "מקור ראשון", toSourceId: "מקור שני",
};
const keywords = /(\b(?:SELECT|FROM|WHERE|LEFT|RIGHT|INNER|OUTER|FULL|JOIN|ON|AS|WITH|GROUP BY|ORDER BY|HAVING|LIMIT|DISTINCT|AND|OR|OVER|PARTITION BY|QUALIFY|DESC|ASC|COUNT|SUM|AVG|MAX|MIN|NULL|CASE|WHEN|THEN|ELSE|END)\b|\x60[^\x60]*\x60|'(?:''|[^'])*')/gi;

function Value({ value }: { value: unknown }) {
  if (Array.isArray(value)) return <ul>{value.map((item, index) => <li key={index}><Value value={item} /></li>)}</ul>;
  if (value && typeof value === "object") return <dl>{Object.entries(value).map(([key, item]) =>
    <div key={key}><dt><bdi>{fieldNames[key] ?? key}</bdi></dt><dd><Value value={item} /></dd></div>)}</dl>;
  return <bdi>{typeof value === "boolean" ? value ? "כן" : "לא" : value === null ? "ללא ערך" : statusNames[String(value)] ?? String(value)}</bdi>;
}

type Flow = Extract<VisualExplanation["views"][number], { kind: "solution-flow" }>;
function FlowView({ view, state, showClause }: { view: Flow; state: AnalysisState; showClause: (id: string) => void }) {
  const names = new Map(view.nodes.map(node => [node.id, node.label]));
  return <article className="card visual"><h3>{view.title}</h3><p>{view.purpose}</p>
    {view.coverage.kind === "partial" && <p>{view.coverage.reason}</p>}
    <ol className="alpha-flow">{view.nodes.map(node => {
      const operation = state.plan?.operations.find(item => item.id === node.operationId);
      const clauses = state.sql?.clauses.filter(clause => clause.operationIds.includes(node.operationId)) ?? [];
      return <li key={node.id}><h4>{node.label}</h4>
        {node.dependencies.length > 0 && <p>תלוי ב־{node.dependencies.map(id => names.get(id) ?? id).join(" · ")}</p>}
        {operation?.output && <p>יחידת רשומה: {operation.output.grain} · אוכלוסייה: {operation.output.population}</p>}
        <div className="chips">{clauses.map((clause, index) => <button key={clause.id} onClick={() => showClause(clause.id)}>קטע SQL{clauses.length > 1 ? ` ${index + 1}` : ""}</button>)}</div>
      </li>;
    })}</ol>
  </article>;
}

export default function Inspector({ state, tab, setTab }: { state?: AnalysisState; tab: number; setTab: (tab: number) => void }) {
  const [showNa, setShowNa] = useState(false);
  const [clauseId, setClauseId] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const clause = state?.sql?.clauses.find(item => item.id === clauseId) ?? state?.sql?.clauses[0];
  const views = state?.visualExplanation?.views.filter(view => view.kind === "solution-flow") ?? [];

  function keyboard(event: KeyboardEvent<HTMLButtonElement>) {
    const next = { ArrowLeft: (tab + 1) % 4, ArrowRight: (tab + 3) % 4, Home: 0, End: 3 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(next);
    document.getElementById(`alpha-tab-${next}`)?.focus();
  }

  return <>
    <div className="tabs" role="tablist" aria-label="מרחב הפתרון">{tabs.map((name, index) => <button key={name} role="tab" id={`alpha-tab-${index}`}
      aria-controls="alpha-panel" aria-selected={index === tab} tabIndex={index === tab ? 0 : -1} onClick={() => setTab(index)} onKeyDown={keyboard}>{name}</button>)}</div>
    <div className="inspect-scroll" id="alpha-panel" role="tabpanel" aria-labelledby={`alpha-tab-${tab}`} tabIndex={0}>
      {!state && <section className="card"><p>תוצרים יופיעו כאן אחרי אימות השלב המתאים.</p></section>}
      {state && tab === 0 && <>
        <div className="split intro"><h3>ממצאי הניתוח</h3><label className="check"><input type="checkbox" checked={showNa} onChange={event => setShowNa(event.target.checked)} /> סעיפים לא רלוונטיים</label></div>
        <ol className="stages">{stages.map(([stage, sections], index) => <li key={stage}><div className="stage-top"><span className="step">{index + 1}</span><h4>{stage}</h4></div>
          {sections.map((title, section) => {
            const id = `${index + 1}.${section + 1}` as keyof typeof state.analysis.sections;
            const items = state.analysis.sections[id]?.filter(({ assessment }) => showNa || assessment.status !== "not-applicable");
            if (state.analysis.sections[id] && !items?.length) return null;
            return <details className="alpha-finding" key={id}><summary><code dir="ltr">{id}</code> {title}</summary>
              {items?.length ? items.map(({ id, assessment }) => <div className="alpha-assessment" id={`finding-${id}`} key={id}>
                <span className={`tag ${assessment.status}`}>{statusNames[assessment.status]}</span> <code dir="ltr">{id}</code>
                {"reason" in assessment && <p>{assessment.reason}</p>}
                {"value" in assessment && <Value value={assessment.value} />}
              </div>) : <p>טרם התקבל ממצא בסעיף זה.</p>}
            </details>;
          })}
        </li>)}</ol>
      </>}
      {state && tab === 1 && <>
        <h3>תבניות</h3>
        {!state.patternMatches.length && <p>טרם התקבלו תבניות.</p>}
        {state.patternMatches.map(item => <article className="card decision" key={item.id}><h4><bdi dir="ltr">{item.patternId}</bdi> {statusNames[item.status]}</h4><p>{item.reason}</p>
          <details><summary>סימוכין</summary><code dir="ltr">{[...item.decisionItemIds, ...item.findingIds].join(" · ")}</code></details>
        </article>)}
        <h3 className="alpha-section-title">החלטות</h3>
        {!state.decisions.length && <p>טרם התקבלו החלטות.</p>}
        {state.decisions.map(item => <article className="card decision" key={item.id}><h4><bdi dir="ltr">{item.decisionItemId}</bdi> · {statusNames[item.status]}</h4><p>{item.rationale}</p>
          <details><summary>כללים, ממצאים וחלופות</summary>
            {!!item.rules.length && <p>כללים <code dir="ltr">{item.rules.join(" · ")}</code></p>}
            {!!item.findingIds.length && <p>ממצאים <code dir="ltr">{item.findingIds.join(" · ")}</code></p>}
            {item.alternatives.map(alternative => <div className="alpha-assessment" key={alternative.id}><code dir="ltr">{alternative.components.join(", ")}</code>
              <p>{alternative.id === item.selectedAlternativeId ? "נבחרה · " : ""}{alternative.reason}</p></div>)}
          </details>
        </article>)}
      </>}
      {state && tab === 2 && (state.sql ? <>
        <div className="split intro"><h3>שאילתת BigQuery</h3><button onClick={async () => {
          try { await navigator.clipboard.writeText(state.sql!.query); setCopyMessage("השאילתה הועתקה."); }
          catch { setCopyMessage("אפשר לסמן ולהעתיק את הקוד ידנית."); }
        }}>העתקת SQL</button></div>
        <span role="status">{copyMessage}</span>
        {state.sql.kind === "conditional-example" && <section className="notice warn"><strong>דוגמה מותנית בהנחות</strong><ul>{state.sql.assumptions.map((text, index) => <li key={index}>{text}</li>)}</ul></section>}
        <p className="notice">השאילתה עברה אימות מבני של תוצר הבקר. נכונות עסקית והרצה ב־BigQuery לא נבדקו.</p>
        <pre className="codebox alpha-code" dir="ltr"><code>{clause ? <>
          <Highlight sql={state.sql.query.slice(0, clause.start)} /><mark><Highlight sql={state.sql.query.slice(clause.start, clause.end)} /></mark><Highlight sql={state.sql.query.slice(clause.end)} />
        </> : <Highlight sql={state.sql.query} />}</code></pre>
        <section className="card sql-info"><h4>מדוע נבחר הפתרון</h4><p>{state.sql.why}</p>
          {clause && <label className="field">פירוק השאילתה<select dir="ltr" value={clause.id} onChange={event => setClauseId(event.target.value)}>
            {state.sql.clauses.map(item => <option key={item.id} value={item.id}>{item.excerpt.replace(/\s+/g, " ").slice(0, 105)}</option>)}</select></label>}
          {clause && <p>{clause.explanation}</p>}
          {views.length > 0 && <button onClick={() => setTab(3)}>פתיחת זרימת הפתרון</button>}
        </section>
      </> : <p>טרם התקבלה שאילתה מאומתת.</p>)}
      {state && tab === 3 && (views.length ? views.map(view => <FlowView key={view.id} view={view} state={state} showClause={id => { setClauseId(id); setTab(2); }} />)
        : <p>אין המחשה זמינה לתוצר הנוכחי.</p>)}
    </div>
  </>;
}
function Highlight({ sql }: { sql: string }) {
  return sql.split(keywords).map((token, index) => <span key={index} className={index % 2 ? (/^['\x60]/.test(token) ? "literal" : "keyword") : undefined}>{token}</span>);
}
