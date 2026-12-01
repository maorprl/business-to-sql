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
  const timeout = AbortSignal.timeout(45_000);
  const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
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
    const response = await fetch(endpoint + ":generateContent", {
      method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      cache: "no-store", redirect: "error", signal,
      body: JSON.stringify({ contents: [{ parts: [{ text: request.message }] }], generationConfig: { responseMimeType: "application/json", responseJsonSchema, maxOutputTokens: output } }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => undefined);
      if (response.status === 429) {
        const violations = error?.error?.details?.flatMap((item: { violations?: { quotaDimensions?: { model?: string } }[] }) => item.violations ?? []);
        const scope = violations?.length ? violations.every((item: { quotaDimensions?: { model?: string } }) => item.quotaDimensions?.model) ? "model" : "provider" : "unknown";
        throw new OpenRouterError("quota_exceeded", scope, "מגבלת הקצב או המכסה של Gemini נוצלה.");
      }
      throw new OpenRouterError(response.status === 402 ? "payment_required" : response.status === 404 || response.status === 503 ? "model_unavailable" : "upstream_error", undefined, "Gemini לא השלים את הבקשה.");
    }
    const parsed = payload.safeParse(await response.json());
    if (!parsed.success) throw new OpenRouterError("invalid_output", undefined, "Gemini לא החזיר פלט מובנה תקין.");
    const result = parsed.data;
    metrics.responseModelId = result.modelVersion;
    if (result.modelVersion !== model) throw new OpenRouterError("routing_mismatch", undefined, "Gemini דיווח על מודל שונה.");
    metrics.inputTokens = result.usageMetadata?.promptTokenCount;
    metrics.outputTokens = result.usageMetadata?.candidatesTokenCount;
    metrics.totalTokens = result.usageMetadata?.totalTokenCount;
    const candidate = result.candidates[0];
    if (candidate.finishReason !== "STOP") throw new OpenRouterError(candidate.finishReason === "MAX_TOKENS" ? "output_limit" : "invalid_output");
    const checked = schema.safeParse(JSON.parse(candidate.content?.parts.filter(part => !part.thought).map(part => part.text ?? "").join("") ?? ""));
    if (!checked.success) throw new OpenRouterError("invalid_output", undefined, "Gemini לא החזיר פלט מובנה תקין.");
    return { value: checked.data, metrics };
  } catch (error) {
    if (error instanceof OpenRouterError) throw error;
    throw new OpenRouterError(signal.aborted ? "timed_out" : error instanceof SyntaxError ? "invalid_output" : "upstream_error", undefined, "Gemini לא השלים את הבקשה.");
  } finally {
    metrics.durationMs = Math.round(performance.now() - started);
    request.onMetrics?.({ ...metrics });
  }
}
