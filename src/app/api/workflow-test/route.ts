import { alphaAuthorized, alphaChallenge, alphaEnabled, alphaSameOrigin } from "../../../ai/alpha-access";
import { checkpointKeyConfigured, openCheckpoint, sealCheckpoint } from "../../../workflow/alpha-checkpoint";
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
export const maxDuration = 160;

const workflowPost = workflowRequestSchema.extend({ resumeToken: z.string().min(1).max(1_333_400).optional() });
const noStore = { "Cache-Control": "no-store" };
type SavedCheckpoint = { input: WorkflowRequest; checkpoint: WorkflowCheckpoint; expires: number; busy: boolean };
const localProcess = globalThis as typeof globalThis & { businessToSqlCheckpoints?: Map<string, SavedCheckpoint> };
const checkpoints = localProcess.businessToSqlCheckpoints ??= new Map<string, SavedCheckpoint>();
const lifetime = 30 * 60 * 1000;

export async function POST(request: Request) {
  const alpha = alphaEnabled();
  if (alpha && !alphaAuthorized(request.headers)) return alphaChallenge();
  if (alpha && !alphaSameOrigin(request)) return new Response(null, { status: 403, headers: noStore });
  if (alpha && !checkpointKeyConfigured()) return Response.json({ error: "תצורת ה־Alpha חסרה." }, { status: 503, headers: noStore });
  if (!alpha && !allowsLocalTest(request.headers, true)) return new Response(null, { status: 404, headers: noStore });
  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  const input = contentType === "application/json"
    ? workflowPost.safeParse(await request.json().catch(() => undefined))
    : undefined;
  if (!input?.success) {
    return Response.json({ error: "יש לבחור מודל חינמי, להזין שאלה ולספק סכימה תקינה אם נדרשת." }, { status: 400, headers: noStore });
  }

  const { resumeToken, ...workflowInput } = input.data;
  for (const [token, saved] of checkpoints) if (saved.expires <= Date.now() && !saved.busy) checkpoints.delete(token);
  const resumed = !alpha && resumeToken ? checkpoints.get(resumeToken) : undefined;
  const portable = alpha && resumeToken ? openCheckpoint(workflowInput, resumeToken) : undefined;
  if (resumeToken && !portable && (!resumed || resumed.busy || !isDeepStrictEqual(workflowInput, resumed.input))) {
    return Response.json({ error: "נקודת ההמשך אינה זמינה או שהשאלה, המודל או הסכימה השתנו." }, { status: 409, headers: noStore });
  }
  if (resumed) resumed.busy = true;
  let activeToken = alpha ? undefined : resumeToken;

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal, AbortSignal.timeout(150_000)]);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let portableCheckpoint = portable;
      function emit(event: WorkflowEvent) {
        const saved = activeToken ? checkpoints.get(activeToken) : undefined;
        if (portableCheckpoint && event.type === "measurement") {
          const result = portableCheckpoint.result;
          portableCheckpoint = { ...portableCheckpoint, result: { ...result, measurements: [...result.measurements, event.measurement] } };
        }
        if (saved && event.type === "measurement") {
          const result = saved.checkpoint.result;
          saved.checkpoint = { ...saved.checkpoint, result: { ...result, measurements: [...result.measurements, event.measurement] } };
        }
        if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }
      try {
        const index = loadKnowledgeIndex({ commit: (alpha ? process.env.VERCEL_GIT_COMMIT_SHA : process.env.WORKFLOW_KNOWLEDGE_COMMIT) || undefined });
        const resume = portable ?? resumed?.checkpoint;
        if (resume && (resume.result.knowledgeVersion !== index.version ||
            resume.result.state.knowledge.commit !== index.commit)) {
          throw new WorkflowError("analysis", "checkpoint_stale", "גרסת הידע השתנתה. יש להתחיל ניתוח חדש.");
        }
        const result = await runWorkflow(workflowInput, {
          index, signal, emit, resume,
          save(checkpoint) {
            if (alpha) {
              portableCheckpoint = checkpoint;
              return sealCheckpoint(workflowInput, checkpoint);
            }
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
        if (portableCheckpoint && !signal.aborted && failure.code !== "checkpoint_stale") {
          try {
            emit({ type: "checkpoint", result: portableCheckpoint.result, resumeToken: sealCheckpoint(workflowInput, portableCheckpoint) });
          } catch {
            // Keep the original error when a checkpoint cannot be sealed.
          }
        }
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
