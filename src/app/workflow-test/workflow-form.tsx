"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { FreeModel } from "../../ai/openrouter-contracts";
import { workflowPhases, type StageMeasurement, type WorkflowEvent, type WorkflowPhase, type WorkflowResult } from "../../workflow/contracts";
import { WorkflowResultView } from "./workflow-result";
import styles from "./workflow.module.css";

const labels: Record<WorkflowPhase, string> = {
  analysis: "ניתוח השאלה", recognition: "זיהוי תבניות", decisions: "קבלת החלטות",
  "sql-components": "בחירת רכיבי SQL", sql: "יצירת שאילתה", validation: "אימות", explanation: "הסבר והמחשה",
};
const callLabels = { analysis: labels.analysis, recognition: labels.recognition, solution: "גיבוש הפתרון" };
const schemaExample = JSON.stringify({
  id: "retail-schema", origin: "supplied", evidence: "סכימת דוגמה שהוזנה ידנית",
  tables: [{ id: "orders", name: "orders", columns: [{ id: "region", name: "region", type: "STRING" }], keys: [] }],
  relationships: [],
}, null, 2);

async function readEvents(response: Response, onEvent: (event: WorkflowEvent) => void) {
  if (!response.ok || !response.body) {
    const failure = await response.json().catch(() => undefined);
    throw new Error(typeof failure?.error === "string" ? failure.error : "לא התקבלה תשובה מהשרת המקומי.");
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let terminal = false;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += chunk.value;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line) as WorkflowEvent;
        onEvent(event);
        if (event.type === "result" || event.type === "error") terminal = true;
      }
    }
    if (!terminal || buffer.trim()) throw new Error("החיבור נסגר לפני סיום התהליך.");
  } finally {
    reader.releaseLock();
  }
}

export function WorkflowForm() {
  const [models, setModels] = useState<FreeModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [modelId, setModelId] = useState("");
  const [question, setQuestion] = useState("");
  const [schemaText, setSchemaText] = useState("");
  const [phase, setPhase] = useState<WorkflowPhase>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [details, setDetails] = useState<string[]>([]);
  const [result, setResult] = useState<WorkflowResult>();
  const [measurements, setMeasurements] = useState<StageMeasurement[]>([]);
  const [resumeToken, setResumeToken] = useState<string>();
  const current = useRef<AbortController | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/openrouter-test", { signal: abort.signal, cache: "no-store" });
        const payload = await response.json().catch(() => undefined);
        if (!response.ok) throw new Error(payload?.error?.message ?? "טעינת המודלים נכשלה.");
        const eligible = (payload.models as FreeModel[]).filter((model) => model.structuredOutput && model.contextLength);
        setModels(eligible);
        if (!eligible.length) setError("אין כרגע מודל חינמי מאומת עם פלט מובנה וחלון הקשר מדווח.");
      } catch (cause) {
        if (!abort.signal.aborted) setError(cause instanceof Error ? cause.message : "טעינת המודלים נכשלה.");
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => { abort.abort(); current.current?.abort(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await start();
  }

  async function start(token?: string) {
    if (current.current || !modelId || !question.trim()) return;
    setError("");
    setDetails([]);
    if (!token) { setResult(undefined); setMeasurements([]); setResumeToken(undefined); }
    setPhase(undefined);
    let dataSchema: unknown;
    try {
      dataSchema = schemaText.trim() ? JSON.parse(schemaText) : undefined;
    } catch {
      setError("הסכימה אינה JSON תקין.");
      return;
    }
    const abort = new AbortController();
    current.current = abort;
    setRunning(true);
    try {
      const response = await fetch("/api/workflow-test", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId, question, dataSchema, resumeToken: token }), signal: abort.signal,
      });
      await readEvents(response, (event) => {
        if (event.type === "progress") setPhase(event.phase);
        if (event.type === "measurement") setMeasurements((current) => [...current, event.measurement]);
        if (event.type === "checkpoint" || event.type === "result") setResult(event.result);
        if (event.type === "checkpoint") setResumeToken(event.resumeToken);
        if (event.type === "result") setResumeToken(undefined);
        if (event.type === "error") {
          setPhase(event.phase);
          setError(`${labels[event.phase]} — ${event.message}`);
          setDetails(event.details ?? []);
        }
      });
    } catch (cause) {
      setError(abort.signal.aborted ? "הניתוח הופסק." : cause instanceof Error ? cause.message : "לא ניתן להתחיל את הניתוח.");
    } finally {
      current.current = null;
      setRunning(false);
    }
  }

  return (
    <>
      <form className={styles.form} onSubmit={submit}>
        <label htmlFor="workflow-model">מודל חינמי</label>
        <select id="workflow-model" dir="ltr" required disabled={loading || running} value={modelId}
          onChange={(event) => { setModelId(event.target.value); setResumeToken(undefined); }}>
          <option value="">{loading ? "טוען מודלים…" : "בחרו מודל"}</option>
          {models.map(({ id, name, contextLength }) => <option key={id} value={id}>{name} · {contextLength?.toLocaleString()} context</option>)}
        </select>
        <label htmlFor="workflow-question">שאלה עסקית</label>
        <textarea id="workflow-question" dir="auto" required maxLength={4000} rows={3} disabled={running}
          value={question} onChange={(event) => { setQuestion(event.target.value); setResumeToken(undefined); }} />
        <label htmlFor="workflow-schema">סכימת נתונים ב־JSON (אופציונלי)</label>
        <textarea id="workflow-schema" dir="ltr" rows={4} disabled={running}
          value={schemaText} onChange={(event) => { setSchemaText(event.target.value); setResumeToken(undefined); }} />
        <details>
          <summary>דוגמת פורמט לסכימה</summary>
          <pre dir="ltr">{schemaExample}</pre>
        </details>
        <div className={styles.actions}>
          <button type="submit" disabled={running || !modelId || !question.trim()}>{running ? "מנתח…" : "ניתוח ויצירת SQL"}</button>
          {!running && error && resumeToken && <button type="button" onClick={() => void start(resumeToken)}>המשך מנקודת האימות</button>}
          {running && <button type="button" onClick={() => current.current?.abort()}>עצירה</button>}
        </div>
      </form>
      {phase && (
        <section className={styles.block} aria-live="polite">
          <h2>התקדמות</h2>
          <ol className={styles.phases}>
            {workflowPhases.map((step) => <li key={step} aria-current={step === phase ? "step" : undefined}>{labels[step]}</li>)}
          </ol>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {details.length > 0 && <details><summary>פרטי אימות</summary><pre dir="ltr">{details.join("\n")}</pre></details>}
      {measurements.length > 0 && (
        <details className={styles.block}>
          <summary>מדידות הקריאות</summary>
          <ul>
            {measurements.map(({ stage, contextBytes, knowledgeBytes, outputBudget, metrics }, attempt) => (
              <li key={attempt}>{callLabels[stage]} — {metrics.generationCalls} קריאות, {metrics.durationMs} מ״ש,
                {" "}{contextBytes.toLocaleString()} בתים בהקשר ({knowledgeBytes.toLocaleString()} מהם ידע), תקציב {outputBudget} טוקנים
                {metrics.totalTokens !== undefined ? `, שימוש ${metrics.totalTokens} טוקנים` : ""}
                {metrics.inputTokens !== undefined ? ` (קלט ${metrics.inputTokens}, פלט ${metrics.outputTokens ?? "לא דווח"})` : ""}
                {" "}<bdi>{metrics.responseModelId ?? metrics.modelId}</bdi></li>
            ))}
          </ul>
        </details>
      )}
      {result && <WorkflowResultView result={result} />}
    </>
  );
}
