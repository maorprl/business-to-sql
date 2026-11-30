import { z } from "zod";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { allowsLocalTest } from "../../../ai/local-test-access";
import { loadKnowledgeIndex } from "../../../knowledge/load.mts";
import { runWorkflow, WorkflowError, type WorkflowCheckpoint } from "../../../workflow/controller";
import type { WorkflowEvent, WorkflowRequest } from "../../../workflow/contracts";
import { workflowRequestSchema } from "../../../workflow/drafts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const workflowPost = workflowRequestSchema.extend({ resumeToken: z.uuid().optional() });
const noStore = { "Cache-Control": "no-store" };
type SavedCheckpoint = { input: WorkflowRequest; checkpoint: WorkflowCheckpoint; expires: number; busy: boolean };
const localProcess = globalThis as typeof globalThis & { businessToSqlCheckpoints?: Map<string, SavedCheckpoint> };
const checkpoints = localProcess.businessToSqlCheckpoints ??= new Map<string, SavedCheckpoint>();
const lifetime = 30 * 60 * 1000;

export async function POST(request: Request) {
  if (!allowsLocalTest(request.headers, true)) return new Response(null, { status: 404, headers: noStore });
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  const input = contentType === "application/json"
    ? workflowPost.safeParse(await request.json().catch(() => undefined))
    : undefined;
  if (!input?.success) {
    return Response.json({ error: "יש לבחור מודל חינמי, להזין שאלה ולספק סכימה תקינה אם נדרשת." }, { status: 400, headers: noStore });
  }

  const { resumeToken, ...workflowInput } = input.data;
  for (const [token, saved] of checkpoints) if (saved.expires <= Date.now() && !saved.busy) checkpoints.delete(token);
  const resumed = resumeToken ? checkpoints.get(resumeToken) : undefined;
  if (resumeToken && (!resumed || resumed.busy || !isDeepStrictEqual(workflowInput, resumed.input))) {
    return Response.json({ error: "נקודת ההמשך אינה זמינה או שהשאלה, המודל או הסכימה השתנו." }, { status: 409, headers: noStore });
  }
  if (resumed) resumed.busy = true;
  let activeToken = resumeToken;

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      function emit(event: WorkflowEvent) {
        const saved = activeToken ? checkpoints.get(activeToken) : undefined;
        if (saved && event.type === "measurement") {
          const result = saved.checkpoint.result;
          saved.checkpoint = { ...saved.checkpoint, result: { ...result, measurements: [...result.measurements, event.measurement] } };
        }
        if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      try {
        const index = loadKnowledgeIndex({ commit: process.env.WORKFLOW_KNOWLEDGE_COMMIT || undefined });
        if (resumed && (resumed.checkpoint.result.knowledgeVersion !== index.version ||
            resumed.checkpoint.result.state.knowledge.commit !== index.commit)) {
          throw new WorkflowError("analysis", "checkpoint_stale", "גרסת הידע השתנתה. יש להתחיל ניתוח חדש.");
        }
        const result = await runWorkflow(workflowInput, {
          index, signal, emit, resume: resumed?.checkpoint,
          save(checkpoint) {
            if (activeToken) checkpoints.delete(activeToken);
            activeToken = undefined;
            if (checkpoints.size >= 32) {
              const oldest = [...checkpoints].find(([, entry]) => !entry.busy);
              if (!oldest) return;
              checkpoints.delete(oldest[0]);
            }
            const token = randomUUID();
            checkpoints.set(token, { input: workflowInput, checkpoint, expires: Date.now() + lifetime, busy: true });
            activeToken = token;
            return token;
          },
        });
        if (activeToken) checkpoints.delete(activeToken);
        emit({ type: "result", result });
      } catch (error) {
        const failure = error instanceof WorkflowError ? error
          : new WorkflowError("analysis", "workflow_unavailable", "תהליך הניתוח לא זמין או שגרסת מקורות הידע אינה תקינה.");
        emit({ type: "error", phase: failure.phase, code: failure.code, message: failure.message, details: failure.details });
      } finally {
        const saved = activeToken ? checkpoints.get(activeToken) : undefined;
        if (saved) saved.busy = false;
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel() { abort.abort(); },
  });

  return new Response(stream, {
    headers: { ...noStore, "Content-Type": "application/x-ndjson; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}
