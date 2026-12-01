import "server-only";
import { z } from "zod";
import type { FreeModel, GenerationMetrics } from "./openrouter-contracts";
import { OpenRouterError } from "./openrouter-errors";
import type { GenerationRequest } from "./openrouter";

const model = "gemini-3.8-flash";
export const geminiId = "google/gemini-3.8-flash";
const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + model;

function key() {
  // The Developer API model catalog does not prove the project's billing tier.
  return process.env.GEMINI_FREE_PROJECT_CONFIRMED === "1" ? process.env.GEMINI_API_KEY?.trim() : undefined;
}

export async function geminiModel(signal?: AbortSignal): Promise<FreeModel | undefined> {
  const apiKey = key();
  if (!apiKey) return;
  const timeout = AbortSignal.timeout(5_000);
  const response = await fetch(endpoint, { headers: { "x-goog-api-key": apiKey }, cache: "no-store", redirect: "error", signal: signal ? AbortSignal.any([timeout, signal]) : timeout });
  if (!response.ok) return;
  const parsed = z.object({ name: z.literal("models/gemini-3.8-flash"), inputTokenLimit: z.int().positive(), outputTokenLimit: z.int().positive(), supportedGenerationMethods: z.array(z.string()) }).safeParse(await response.json());
  if (!parsed.success || !parsed.data.supportedGenerationMethods.includes("generateContent")) return;
  return { id: geminiId, name: "Gemini 3.8 Flash", structuredOutput: true, contextLength: parsed.data.inputTokenLimit, outputLimit: parsed.data.outputTokenLimit, provider: "gemini" };
}

const payload = z.object({
  modelVersion: z.string(),
  candidates: z.array(z.object({ finishReason: z.string(), content: z.object({ parts: z.array(z.object({ text: z.string().optional(), thought: z.boolean().optional() })) }).optional() })).length(1),
  usageMetadata: z.object({ promptTokenCount: z.number().optional(), candidatesTokenCount: z.number().optional(), totalTokenCount: z.number().optional() }).optional(),
});

export async function generateGemini<T>(request: GenerationRequest, schema: z.ZodType<T>, available: FreeModel) {
  const metrics: GenerationMetrics = { modelId: geminiId, provider: "gemini", generationCalls: 0, durationMs: 0 };
  const started = performance.now();
  const timeout = AbortSignal.timeout(55_000);
  const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
  let checkpoint = "preflight";
  let httpStatus: number | undefined;
  let outcome = "received";
  let diagnostic: string[] | undefined;
  try {
    const apiKey = key();
    if (!apiKey) throw new OpenRouterError("model_unavailable");
    const { $schema, ...responseJsonSchema } = z.toJSONSchema(schema);
    void $schema;
    const output = request.budget?.maxOutputTokens ?? 512;
    const bytes = Math.max(request.budget?.contextBytes ?? 0, Buffer.byteLength(request.message) + Buffer.byteLength(JSON.stringify(responseJsonSchema)));
    if (output > (available.outputLimit ?? 0) || bytes + output + 1024 > (available.contextLength ?? 0)) throw new OpenRouterError("context_limit");
    signal.throwIfAborted();
    metrics.generationCalls++;
    checkpoint = "google-api";
    const response = await fetch(endpoint + ":generateContent", {
      method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      cache: "no-store", redirect: "error", signal,
      body: JSON.stringify({ contents: [{ parts: [{ text: request.message }] }], generationConfig: { responseMimeType: "application/json", responseJsonSchema, maxOutputTokens: output, thinkingConfig: { thinkingLevel: "LOW", includeThoughts: false } } }),
    });
    httpStatus = response.status;
    if (!response.ok) {
      const error = await response.json().catch(() => undefined);
      const rpc = typeof error?.error?.status === "string" && /^[A-Z_]{1,50}$/.test(error.error.status) ? error.error.status : undefined;
      diagnostic = [`Google API HTTP ${response.status}${rpc ? " · " + rpc : ""}`];
      const description = typeof error?.error?.message === "string" ? error.error.message : "";
      if (/schema|generation.config/i.test(description)) diagnostic.push("Google דחה את תצורת הפלט המובנה.");
      if (/api key.*(?:invalid|not valid)|permission.denied/i.test(description)) diagnostic.push("Google דחה את מפתח ה־API או את ההרשאה.");
      if (response.status === 429) {
        const violations = error?.error?.details?.flatMap((item: { violations?: { quotaDimensions?: { model?: string } }[] }) => item.violations ?? []);
        const scope = violations?.length ? violations.every((item: { quotaDimensions?: { model?: string } }) => item.quotaDimensions?.model) ? "model" : "provider" : "unknown";
        throw new OpenRouterError("quota_exceeded", scope, "מגבלת הקצב או המכסה של Gemini נוצלה.", diagnostic);
      }
      throw new OpenRouterError(response.status === 402 ? "payment_required" : response.status === 401 || response.status === 403 ? "unauthorized" : response.status === 404 || response.status === 503 ? "model_unavailable" : "upstream_error", undefined, `Gemini החזיר שגיאת API (HTTP ${response.status}).`, diagnostic);
    }
    checkpoint = "response-envelope";
    const parsed = payload.safeParse(await response.json());
    if (!parsed.success) throw new OpenRouterError("invalid_output", undefined, "Gemini לא החזיר פלט מובנה תקין.");
    checkpoint = "model-identity";
    const result = parsed.data;
    metrics.responseModelId = result.modelVersion;
    if (result.modelVersion !== model) throw new OpenRouterError("routing_mismatch", undefined, "Gemini דיווח על מודל שונה.");
    metrics.inputTokens = result.usageMetadata?.promptTokenCount;
    metrics.outputTokens = result.usageMetadata?.candidatesTokenCount;
    metrics.totalTokens = result.usageMetadata?.totalTokenCount;
    checkpoint = "candidate";
    const candidate = result.candidates[0];
    if (candidate.finishReason !== "STOP") throw new OpenRouterError(candidate.finishReason === "MAX_TOKENS" ? "output_limit" : "invalid_output");
    checkpoint = "response-schema";
    const checked = schema.safeParse(JSON.parse(candidate.content?.parts.filter(part => !part.thought).map(part => part.text ?? "").join("") ?? ""));
    if (!checked.success) throw new OpenRouterError("invalid_output", undefined, "Gemini החזיר תשובה שנדחתה בבדיקת המבנה.", checked.error.issues.slice(0, 8).map(issue => `${issue.path.join(".") || "שורש התוצר"}: ${issue.message.slice(0, 240)}`));
    return { value: checked.data, metrics };
  } catch (error) {
    if (error instanceof OpenRouterError) { outcome = error.code; throw error; }
    const code = signal.aborted ? "timed_out" : error instanceof SyntaxError ? "invalid_output" : "upstream_error";
    outcome = code;
    diagnostic = [timeout.aborted ? (httpStatus === undefined ? "זמן ההמתנה הסתיים לפני שהתקבלה תגובת HTTP מ־Google." : "זמן ההמתנה הסתיים במהלך קריאת תשובת Google.") : request.signal?.aborted ? "הבקשה בוטלה." : `נקודת הכשל: ${checkpoint}`];
    throw new OpenRouterError(code, undefined, code === "timed_out" ? "תם זמן ההמתנה ל־Gemini." : "Gemini לא השלים את הבקשה.", diagnostic);
  } finally {
    metrics.durationMs = Math.round(performance.now() - started);
    console.info("[gemini]", { modelId: geminiId, checkpoint, httpStatus, outcome, diagnostic, generationCalls: metrics.generationCalls, durationMs: metrics.durationMs });
    request.onMetrics?.({ ...metrics, outcome });
  }
}
