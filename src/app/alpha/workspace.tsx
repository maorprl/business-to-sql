"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { FreeModel } from "../../ai/openrouter-contracts";
import type { DataSchema } from "../../schemas/inputs";
import type { StageMeasurement, WorkflowPhase, WorkflowRequest, WorkflowResult } from "../../workflow/contracts";
import { readEvents } from "../../workflow/read-events";
import Inspector from "./inspector";
import SchemaEditor from "./schema-editor";

const labels: Record<WorkflowPhase, string> = {
  analysis: "ניתוח השאלה", recognition: "זיהוי תבניות", decisions: "קבלת החלטות",
  "sql-components": "בחירת רכיבי SQL", sql: "יצירת שאילתה", validation: "אימות", explanation: "הסבר והמחשה",
};
type Area = "nav" | "chat" | "solution";
type Attempt = { input: WorkflowRequest; question: string; result?: WorkflowResult; token?: string; phase?: WorkflowPhase; error?: string; code?: string; details?: string[]; measurements?: StageMeasurement[] };

export default function AlphaWorkspace() {
  const [draft, setDraft] = useState("");
  const [clarification, setClarification] = useState("");
  const [models, setModels] = useState<FreeModel[]>([]);
  const [model, setModel] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [schema, setSchema] = useState<DataSchema>();
  const [attempt, setAttempt] = useState<Attempt>();
  const [running, setRunning] = useState(false);
  const [tab, setTab] = useState(0);
  const [runId, setRunId] = useState(0);
  const [dark, setDark] = useState(false);
  const [folded, setFolded] = useState({ nav: false, solution: false });
  const [area, setArea] = useState<Area>("chat");
  const [modal, setModal] = useState<"schema" | "settings">();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const hasClarification = Boolean(attempt?.result?.stoppingReason && attempt.result.state.analysis.coverage === "partial" && !attempt.error);

  useEffect(() => {
    const controller = new AbortController();
    async function fetchModels() {
      try {
        const response = await fetch("/api/openrouter-test", { signal: controller.signal, cache: "no-store" });
        const payload = await response.json().catch(() => undefined);
        if (!response.ok || !Array.isArray(payload?.models)) throw new Error(payload?.error?.message ?? "טעינת רשימת המודלים נכשלה.");
        const free = (payload.models as FreeModel[]).filter(item => item.structuredOutput && item.contextLength);
        if (controller.signal.aborted) return;
        setModels(free);
        setModel(current => current === "auto" || free.some(item => item.id === current) ? current : "auto");
        setCatalogError(free.length ? "" : "אין כרגע מודל חינמי מאומת עם פלט מובנה.");
      } catch (error) {
        if (controller.signal.aborted) return;
        setModels([]);
        setModel("");
        setCatalogError(error instanceof Error ? error.message : "טעינת רשימת המודלים נכשלה.");
      } finally {
        if (!controller.signal.aborted) setCatalogLoading(false);
      }
    }
    void fetchModels();
    return () => controller.abort();
  }, [catalogRevision]);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (modal && !dialog.current?.open) dialog.current?.showModal();
    if (!modal && dialog.current?.open) dialog.current.close();
  }, [modal]);

  async function analyze(work: Attempt, resume = false) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setRunning(true);
    setAttempt({ ...work, error: undefined, code: undefined, details: undefined });
    setArea("chat");
    if (!resume) { setTab(0); setRunId(value => value + 1); }
    try {
      const response = await fetch("/api/workflow-test", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...work.input, resumeToken: resume ? work.token : undefined }), signal: controller.signal,
      });
      if (response.status === 409) setAttempt(current => current && ({ ...current, token: undefined }));
      await readEvents(response, event => {
        if (event.type === "measurement") setAttempt(current => current && ({ ...current, measurements: [...(current.measurements ?? []), event.measurement] }));
        if (event.type === "progress") setAttempt(current => current && ({ ...current, phase: event.phase }));
        if (event.type === "checkpoint") setAttempt(current => current && ({ ...current, result: event.result, token: event.resumeToken }));
        if (event.type === "result") setAttempt(current => current && ({ ...current, result: event.result, token: undefined }));
        if (event.type === "error") setAttempt(current => current && ({
          ...current, error: event.message, code: event.code, phase: event.phase, details: event.details,
          token: event.code === "checkpoint_stale" ? undefined : current.token,
        }));
      });
    } catch (cause) {
      const message = controller.signal.aborted ? "הניתוח הופסק." :
        cause instanceof Error && /[\u0590-\u05ff]/.test(cause.message) ? cause.message : "החיבור לשרת הופסק לפני סיום הניתוח.";
      setAttempt(current => current && ({ ...current, error: message }));
    } finally {
      request.current = null;
      setRunning(false);
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!model || !draft.trim() || running || catalogLoading || !models.length) return;
    const question = draft.trim();
    void analyze({ question, input: { question, modelId: model, dataSchema: schema } });
    setClarification("");
  }

  function answer(event: FormEvent) {
    event.preventDefault();
    if (!attempt || !hasClarification || running || !clarification.trim()) return;
    const question = `${attempt.input.question}\n\nשאלת הבהרה: ${attempt.result?.stoppingReason}\nתשובת המשתמש: ${clarification.trim()}`;
    if (question.length > 4000) { setDraft(question.slice(0, 4000)); clearAttempt(); return; }
    const text = clarification.trim();
    setClarification("");
    void analyze({ question: `${attempt.question}\n\nהבהרה: ${text}`, input: { ...attempt.input, question } });
  }

  function clearAttempt() { setAttempt(undefined); setClarification(""); setTab(0); setArea("chat"); }
  function open(pane: Area) {
    setArea(pane);
    if (pane !== "chat") setFolded(current => ({ ...current, [pane]: false }));
  }
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); }
  }

  return <div className="prototype alpha" dir="rtl" data-theme={dark ? "dark" : "light"}>
    <header className="topbar"><div className="brand"><span className="brand-mark" aria-hidden="true">⌁</span><div><b>משאלה עסקית ל־SQL</b><small>סביבת עבודה לאנליסטים</small></div></div>
      <div className="top-actions"><span className="demo-pill">אלפא אישית</span><button className="icon" aria-label={dark ? "מעבר לערכה בהירה" : "מעבר לערכה כהה"} onClick={() => setDark(!dark)}>{dark ? "☀" : "☾"}</button></div>
    </header>
    <nav className="mobile-nav" aria-label="אזורי עבודה">{([["nav", "סביבת עבודה"], ["chat", "שאלה"], ["solution", "פתרון"]] as const).map(([pane, name]) =>
      <button key={pane} aria-pressed={pane === area} onClick={() => open(pane)}>{name}</button>)}</nav>
    <div className="workgrid" data-area={area} data-nav-folded={folded.nav} data-solution-folded={folded.solution}>
      <aside className="pane nav-pane" aria-label="סביבת עבודה" data-folded={folded.nav}>
        {folded.nav ? <button className="collapsed" onClick={() => open("nav")}>פתיחת סביבת עבודה</button> : <>
          <header className="panel-head"><h2>סביבת עבודה</h2><button aria-label="כיווץ סרגל הצד" onClick={() => setFolded({ ...folded, nav: true })}>⇥</button></header>
          <button className="primary new-chat" disabled={running} onClick={() => { setDraft(""); clearAttempt(); input.current?.focus(); }}>＋ שאלה חדשה</button>
          <nav className="side-actions" aria-label="ניהול"><button disabled={running} onClick={() => setModal("schema")}>▤ סכימת נתונים</button>
            <button onClick={() => setModal("settings")}>⚙ הגדרות המודל</button></nav>
          <footer className="side-footer"><span className="tag">ניתוח לפי בקשה</span><small>כל שאלה מנותחת בנפרד. אם נדרשת הבהרה, אפשר להשלים אותה עבור אותה שאלה.</small></footer>
        </>}
      </aside>
      <main className="pane chat-pane">
        <header className="panel-head"><div><h2>שאלה עסקית</h2><small>{schema ? `סכימה שסופקה · ${schema.tables.length} טבלאות` : "ללא סכימה"}</small></div><button disabled={running} onClick={() => setModal("schema")}>בחירת סכימה</button></header>
        <div className="chat-scroll">
          {!attempt ? <section className="welcome"><span className="welcome-mark" aria-hidden="true">⌁</span><h1>מה תרצו להבין מהנתונים?</h1><p>הזינו שאלה עסקית. הבקר ינתח את הדרישה ויציג את ההחלטות, השאילתה וההסבר שהתקבלו.</p></section> :
          <div className="transcript" aria-label="הניתוח הנוכחי">
            <article className="message user"><small>השאלה שלך</small><p dir="auto">{attempt.question}</p></article>
            {running && <div className="notice" role="status"><span className="spinner" aria-hidden="true" /> {attempt.phase ? labels[attempt.phase] : "מתחיל ניתוח"} <button onClick={() => request.current?.abort()}>עצירה</button></div>}
            {attempt.error && <section className={`notice ${attempt.code === "quota_exceeded" ? "warn" : "danger"}`} role="alert">
              <strong>{attempt.code === "quota_exceeded" ? "המכסה של המודל החינמי נוצלה" : "הניתוח נעצר"}</strong><p>{attempt.error}</p>
              {!!attempt.details?.length && <details><summary>פרטי אימות</summary><ul>{attempt.details.map((detail, index) => <li key={index}><bdi>{detail}</bdi></li>)}</ul></details>}
              {attempt.token && !running && <button onClick={() => void analyze(attempt, true)}>המשך מנקודת האימות</button>}
            </section>}
            {!!(attempt.measurements?.length || attempt.result?.measurements.length) && <details className="card">
              <summary>מודלים וניסיונות לפי שלב</summary>
              <ul>{(attempt.measurements ?? attempt.result?.measurements ?? []).map(({ stage, metrics }, index) => <li key={index}>
                {stage === "analysis" ? "ניתוח" : stage === "recognition" ? "זיהוי תבניות" : "גיבוש פתרון"} · <bdi dir="ltr">{metrics.responseModelId ?? metrics.modelId}</bdi>
                {metrics.generationCalls ? " · בקשת מודל נשלחה" : " · ללא קריאת מודל"}
                {metrics.quotaScope && ` · ${{ model: "מכסת מודל", provider: "מכסת ספק", unknown: "היקף המכסה אינו ידוע" }[metrics.quotaScope]}`}
                {metrics.outcome && metrics.outcome !== "received" && !metrics.quotaScope && " · ניסיון נעצר"}
              </li>)}</ul>
            </details>}
            {hasClarification && <form className="card" onSubmit={answer}>
              <h3>נדרשת הבהרה</h3><p>{attempt.result?.stoppingReason}</p>
              <label className="field">תשובה להבהרה<textarea maxLength={Math.max(0, 4000 - attempt.input.question.length - (attempt.result?.stoppingReason?.length ?? 0) - 35)} value={clarification} onChange={event => setClarification(event.target.value)} /></label>
              <button className="primary" disabled={!clarification.trim() || running}>ניתוח עם ההבהרה</button>
              {attempt.input.question.length + (attempt.result?.stoppingReason?.length ?? 0) >= 3965 && <p>כדי להוסיף הבהרה, קצרו את השאלה בשדה למטה ושלחו אותה מחדש.</p>}
            </form>}
            {!hasClarification && attempt.result?.stoppingReason && !attempt.error && <p className="notice warn" role="status">{attempt.result.stoppingReason}</p>}
            {attempt.result?.state.status === "complete" && <section className="message advisor"><small>תוצר הניתוח</small><p>{attempt.result.state.sql?.why}</p>
              <button onClick={() => { setTab(2); open("solution"); }}>פתיחת השאילתה</button></section>}
            {attempt.result?.state.status === "partial" && !running && <div className="chips"><button onClick={() => { setTab(0); open("solution"); }}>פתיחת ממצאי הניתוח</button></div>}
          </div>}
        </div>
        <form className="composer" onSubmit={submit}>
          <label htmlFor="alpha-question">השאלה העסקית שלך</label>
          <textarea id="alpha-question" ref={input} dir="auto" maxLength={4000} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={onKey} placeholder="כתבו מה תרצו לחשב, לסנן או להשוות" />
          {catalogError && <p className="notice warn" role="status">{catalogError}</p>}
          <div className="split"><button type="button" onClick={() => setModal("settings")}>{catalogLoading ? "טוען מודלים…" : model === "auto" ? "בחירה אוטומטית" : model ? <bdi dir="ltr">{model}</bdi> : "בחירת מודל חינמי"}</button>
            <button className="primary" disabled={catalogLoading || running || !draft.trim() || !model || !models.length}>ניתוח השאלה ↑</button></div>
        </form>
      </main>
      <aside className="pane solution-pane" aria-label="מרחב הפתרון" data-folded={folded.solution}>
        {folded.solution ? <button className="collapsed" onClick={() => open("solution")}>פתיחת הפתרון</button> : <>
          <header className="panel-head"><div><h2>מרחב הפתרון</h2><small>תוצרי הניתוח בפועל</small></div><button onClick={() => setFolded({ ...folded, solution: true })}>כיווץ</button></header>
          <Inspector key={runId} state={attempt?.result?.state} tab={tab} setTab={setTab} />
        </>}
      </aside>
    </div>
    <dialog ref={dialog} onClose={() => setModal(undefined)} onCancel={() => setModal(undefined)} aria-label={modal === "schema" ? "סכימת נתונים" : "הגדרות המודל"}>
      {modal && <header className="panel-head"><h2>{modal === "schema" ? "סכימת נתונים" : "הגדרות המודל"}</h2><button onClick={() => setModal(undefined)}>סגירה</button></header>}
      {modal === "schema" && <SchemaEditor schema={schema} apply={value => { setSchema(value); clearAttempt(); setModal(undefined); }} />}
      {modal === "settings" && <div className="modal-body"><label className="field">מודל חינמי<select dir="ltr" disabled={running || catalogLoading} value={model} onChange={event => setModel(event.target.value)}>
        <option value="auto">בחירה אוטומטית</option>
        {models.map(item => <option key={item.id} value={item.id}>{item.id}</option>)}
      </select></label><p>במצב אוטומטי מותר לעבור עד פעמיים בין מודלים חינמיים. בחירה ידנית מקבעת מודל אחד לכל השלבים ללא מעבר.</p>
        <button disabled={running || catalogLoading} onClick={() => { setCatalogLoading(true); setCatalogRevision(value => value + 1); }}>רענון מודלים</button>
      </div>}
    </dialog>
  </div>;
}
