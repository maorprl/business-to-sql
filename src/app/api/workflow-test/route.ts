import { allowsLocalTest } from "../../../ai/local-test-access";
import { loadKnowledgeIndex } from "../../../knowledge/load.mts";
import { runWorkflow, WorkflowError } from "../../../workflow/controller";
import type { WorkflowEvent } from "../../../workflow/contracts";
import { workflowRequestSchema } from "../../../workflow/drafts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
export async function POST(request: Request) {
  if (!allowsLocalTest(request.headers, true)) return new Response(null, { status: 404, headers: noStore });
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  const input = contentType === "application/json"
    ? workflowRequestSchema.safeParse(await request.json().catch(() => undefined))
    : undefined;
  if (!input?.success) {
    return Response.json({ error: "יש לבחור מודל חינמי, להזין שאלה ולספק סכימה תקינה אם נדרשת." }, { status: 400, headers: noStore });
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      function emit(event: WorkflowEvent) {
        if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      try {
        const index = loadKnowledgeIndex({ commit: process.env.WORKFLOW_KNOWLEDGE_COMMIT || undefined });
        const result = await runWorkflow(input.data, { index, signal, emit });
        emit({ type: "result", result });
      } catch (error) {
        const failure = error instanceof WorkflowError ? error
          : new WorkflowError("analysis", "workflow_unavailable", "תהליך הניתוח לא זמין או שגרסת מקורות הידע אינה תקינה.");
        emit({ type: "error", phase: failure.phase, code: failure.code, message: failure.message, details: failure.details });
      } finally {
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel() { abort.abort(); },
  });

  return new Response(stream, {
    headers: { ...noStore, "Content-Type": "application/x-ndjson; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}
