import "server-only";
import type { z } from "zod";
import { geminiId, geminiModel, generateGemini } from "./gemini";
import { generateFreeStructured, type GenerationRequest } from "./openrouter";
import { listFreeModels } from "./openrouter-catalog";
import type { FreeModel, GenerationMetrics } from "./openrouter-contracts";
import { OpenRouterError } from "./openrouter-errors";

// Provisional tie-break order. Acceptance benchmarks can reorder these once comparable runs succeed.
const preferred = [
  "baidu/ernie-5.5-flash-preview:free", "nvidia/nemotron-3.5-super-vl:free", "particle-ai/particle-1:free", "nvidia/nemotron-3-ultra-550b-a55b:free",
  "nvidia/nemotron-3.5-lightning:free",
];
const retryable = new Set(["quota_exceeded", "model_unavailable", "timed_out", "upstream_error", "context_limit", "structured_unsupported", "missing_key", "unauthorized"]);
const providerOf = (id: string) => id === geminiId ? "gemini" : "openrouter";

export async function listWorkflowModels(signal?: AbortSignal) {
  const [google, router] = await Promise.allSettled([geminiModel(signal), listFreeModels(signal)]);
  const primary = google.status === "fulfilled" && google.value ? [google.value] : [];
  if (router.status === "rejected") {
    if (primary.length) return primary;
    throw router.reason;
  }
  const rank = (id: string) => preferred.includes(id) ? preferred.indexOf(id) : preferred.length;
  return [...primary, ...router.value.filter(item => item.structuredOutput && item.contextLength)
    .sort((a, b) => rank(a.id) - rank(b.id))
    .map(model => ({ ...model, provider: "openrouter" as const }))];
}

export function createFreeModelRouter(
  discover = listWorkflowModels,
  openrouter = generateFreeStructured,
  gemini = generateGemini,
) {
  let models: FreeModel[] | undefined;
  let active: string | undefined;
  let remainingSwitches = 2;
  const excluded = new Set<string>();
  const excludedProviders = new Set<string>();
  return async <T>(request: GenerationRequest, schema: z.ZodType<T>) => {
    if (request.modelId !== "auto" && request.modelId !== geminiId) return openrouter(request, schema);
    request.signal?.throwIfAborted();
    models ??= request.modelId === "auto" ? await discover(request.signal) : [await geminiModel(request.signal)].filter(item => item !== undefined);
    const candidates = models.filter(item => !excluded.has(item.id) && !excludedProviders.has(providerOf(item.id)));
    const order = active ? [...candidates.filter(item => item.id === active), ...candidates.filter(item => item.id !== active)] : candidates;
    let lastError: unknown;
    for (const candidate of order) {
      request.signal?.throwIfAborted();
      if (excludedProviders.has(providerOf(candidate.id))) continue;
      if (active && candidate.id !== active) {
        if (!remainingSwitches) break;
        remainingSwitches--;
      }
      active = candidate.id;
      let metrics: GenerationMetrics | undefined;
      const input = { ...request, modelId: candidate.id, onMetrics: (value: GenerationMetrics) => { metrics = value; } };
      try {
        const result = await (candidate.id === geminiId ? gemini(input, schema, candidate) : openrouter(input, schema));
        request.onMetrics?.({ ...result.metrics, outcome: "received" });
        return result;
      } catch (error) {
        lastError = error;
        const failure = error instanceof OpenRouterError ? error : undefined;
        request.onMetrics?.({ ...(metrics ?? { modelId: candidate.id, generationCalls: 0, durationMs: 0 }), provider: providerOf(candidate.id), outcome: failure?.code ?? "upstream_error", quotaScope: failure?.quotaScope });
        if (request.modelId !== "auto" || request.signal?.aborted || !failure || !retryable.has(failure.code)) throw error;
        excluded.add(candidate.id);
        if (failure.quotaScope === "provider" || failure.code === "missing_key" || failure.code === "unauthorized") excludedProviders.add(providerOf(candidate.id));
      }
    }
    throw lastError ?? new OpenRouterError("model_unavailable", undefined, "אין כעת מודל חינמי מתאים במסגרת ניסיונות המעבר.");
  };
}
