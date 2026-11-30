"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { FreeModel, GenerationMetrics } from "../../ai/openrouter-contracts";

const endpoint = "/api/openrouter-test";
type ErrorPayload = { error: { message: string } };
type Result = { answer: string; metrics: GenerationMetrics };

async function readResponse<T>(response: Response): Promise<T> {
  if (response.ok) return response.json();
  const payload: ErrorPayload | undefined = await response.json().catch(() => undefined);
  throw new Error(payload?.error?.message ?? "הבקשה לשרת המקומי נכשלה.");
}

export function OpenRouterTestForm() {
  const [models, setModels] = useState<FreeModel[]>([]);
  const [modelId, setModelId] = useState("");
  const [message, setMessage] = useState("");
  const [structured, setStructured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result>();
  const selected = models.find((model) => model.id === modelId);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
        const { models } = await readResponse<{ models: FreeModel[] }>(response);
        if (controller.signal.aborted) return;
        setModels(models);
        if (models.length === 0) setError("אין כרגע מודלים חינמיים מאומתים בחשבון.");
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "טעינת המודלים נכשלה.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || !selected || !message.trim()) return;
    setSending(true);
    setError("");
    setResult(undefined);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modelId, message, mode: structured ? "structured" : "text" }),
      });
      setResult(await readResponse<Result>(response));
    } catch (error) {
      setError(error instanceof Error ? error.message : "שליחת ההודעה נכשלה.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <form onSubmit={send} style={{ display: "grid", gap: "0.75rem", marginTop: "1.25rem" }}>
        <label htmlFor="model">מודל חינמי</label>
        <select id="model" dir="ltr" value={modelId} disabled={loading || sending} onChange={(event) => {
          setModelId(event.target.value);
          setStructured(false);
        }} required>
          <option value="">{loading ? "טוען מודלים…" : "בחרו מודל"}</option>
          {models.map((model) => <option key={model.id} value={model.id}>{model.name} ({model.id})</option>)}
        </select>
        <label htmlFor="message">הודעת בדיקה</label>
        <textarea id="message" dir="auto" value={message} onChange={(event) => setMessage(event.target.value)}
          rows={4} maxLength={4000} required disabled={sending} />
        <label>
          <input type="checkbox" checked={structured} onChange={(event) => setStructured(event.target.checked)}
            disabled={!selected?.structuredOutput || sending} />
          {" "}בדיקת פלט מובנה
        </label>
        <button type="submit" disabled={!selected || !message.trim() || sending}>{sending ? "שולח…" : "שליחה"}</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <section aria-live="polite">
          <h2>תשובה</h2>
          <p dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{result.answer}</p>
          <dl>
            <dt>מודל מבוקש</dt><dd><bdi>{result.metrics.modelId}</bdi></dd>
            {result.metrics.responseModelId && <><dt>מודל שדווח</dt><dd><bdi>{result.metrics.responseModelId}</bdi></dd></>}
            <dt>קריאות למודל</dt><dd>{result.metrics.generationCalls}</dd>
            <dt>זמן תגובה</dt><dd>{result.metrics.durationMs} מ״ש</dd>
            {result.metrics.inputTokens !== undefined && <><dt>טוקני קלט</dt><dd>{result.metrics.inputTokens}</dd></>}
            {result.metrics.outputTokens !== undefined && <><dt>טוקני פלט</dt><dd>{result.metrics.outputTokens}</dd></>}
            {result.metrics.totalTokens !== undefined && <><dt>סך הטוקנים</dt><dd>{result.metrics.totalTokens}</dd></>}
            {result.metrics.reportedCost !== undefined && <><dt>עלות מדווחת</dt><dd>{result.metrics.reportedCost} USD</dd></>}
          </dl>
        </section>
      )}
    </>
  );
}
