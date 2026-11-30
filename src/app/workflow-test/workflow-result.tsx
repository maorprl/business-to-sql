import type { VisualExplanation } from "../../schemas";
import type { WorkflowResult } from "../../workflow/contracts";
import styles from "./workflow.module.css";

type Flow = Extract<VisualExplanation["views"][number], { kind: "solution-flow" }>;

function FlowView({ view }: { view: Flow }) {
  const remaining = new Set(view.nodes.map(({ id }) => id));
  const levels: Flow["nodes"][] = [];
  while (remaining.size) {
    const ready = view.nodes.filter(({ id, dependencies }) => remaining.has(id) && dependencies.every((id) => !remaining.has(id)));
    if (!ready.length) break;
    levels.push(ready);
    ready.forEach(({ id }) => remaining.delete(id));
  }
  const names = new Map(view.nodes.map(({ id, label }) => [id, label]));
  return (
    <section className={styles.block}>
      <h2>{view.title}</h2>
      <p>{view.purpose}</p>
      <div className={styles.flow}>
        {levels.map((level) => (
          <ul key={level[0].id} className={styles.level}>
            {level.map(({ id, label, dependencies }) => (
              <li key={id}>
                <strong>{label}</strong>
                {dependencies.length > 0 && <small>← {dependencies.map((item) => names.get(item) ?? item).join(" · ")}</small>}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  );
}

export function WorkflowResultView({ result }: { result: WorkflowResult }) {
  const { state, stoppingReason } = result;
  return (
    <div className={styles.results}>
      {stoppingReason && <p className={styles.notice} role="status">{stoppingReason}</p>}
      <details className={styles.block} open>
        <summary>ממצאי הניתוח</summary>
        {Object.entries(state.analysis.sections).map(([section, entries]) => (
          <section key={section}>
            <h3><bdi>{section}</bdi></h3>
            <ul>
              {entries?.map(({ id, assessment }) => (
                <li key={id}>
                  <bdi>{assessment.status}</bdi>{" — "}
                  {"reason" in assessment && assessment.reason}
                  {"value" in assessment && <pre dir="auto">{JSON.stringify(assessment.value, null, 2)}</pre>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </details>
      {state.patternMatches.length > 0 && (
        <details className={styles.block} open>
          <summary>תבניות</summary>
          <ul>{state.patternMatches.map(({ id, patternId, status, reason }) => (
            <li key={id}><bdi>{patternId ?? status}</bdi> — {reason}</li>
          ))}</ul>
        </details>
      )}
      {state.decisions.length > 0 && (
        <details className={styles.block} open>
          <summary>החלטות ורכיבי SQL</summary>
          <ul>{state.decisions.map(({ id, decisionItemId, rationale, status, alternatives, selectedAlternativeId }) => (
            <li key={id}>
              <bdi>{decisionItemId} · {status}</bdi> — {rationale}
              {selectedAlternativeId && <span> · <bdi>{alternatives.find(({ id }) => id === selectedAlternativeId)?.components.join(", ")}</bdi></span>}
            </li>
          ))}</ul>
        </details>
      )}
      {state.sql && (
        <section className={styles.block}>
          <h2>שאילתת BigQuery</h2>
          {state.sql.kind === "conditional-example" && (
            <div className={styles.notice}>
              <strong>דוגמה מותנית בהנחות</strong>
              <ul>{state.sql.assumptions.map((assumption, index) => <li key={index}>{assumption}</li>)}</ul>
            </div>
          )}
          <pre dir="ltr"><code>{state.sql.query}</code></pre>
          <h3>מדוע נבחר הפתרון</h3>
          <p>{state.sql.why}</p>
          <h3>פירוק השאילתה</h3>
          <ul>{state.sql.clauses.map((clause) => (
            <li key={clause.id}><code dir="ltr">{clause.excerpt}</code> — {clause.explanation}</li>
          ))}</ul>
          <p>האימות בדק מבנה והפניות. השאילתה לא הורצה, ונכונותה האנליטית לא אומתה באופן עצמאי.</p>
        </section>
      )}
      {state.visualExplanation?.views.map((view) => view.kind === "solution-flow" ? <FlowView key={view.id} view={view} /> : null)}
      <details className={styles.block}>
        <summary>JSON לביקורת</summary>
        <pre dir="ltr">{JSON.stringify(result, null, 2)}</pre>
      </details>
    </div>
  );
}
