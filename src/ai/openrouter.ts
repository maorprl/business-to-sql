import "server-only";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { APICallError, generateText, NoObjectGeneratedError, NoOutputGeneratedError, Output, type LanguageModelUsage } from "ai";
import type { z } from "zod";
import { apiUrl, configuredKey, fetchCatalog, requireFreeModel } from "./openrouter-catalog";
import type { GenerationMetrics } from "./openrouter-contracts";
import { fromProviderStatus, OpenRouterError } from "./openrouter-errors";

const maxPrice = { prompt: 0, completion: 0, request: 0, image: 0, audio: 0 };
export type GenerationRequest = {
  modelId: string;
  message: string;
  signal?: AbortSignal;
  budget?: { maxOutputTokens: number; contextBytes: number; reasoningTokens?: number };
  onMetrics?: (metrics: GenerationMetrics) => void;
};
type CallOptions = Pick<Parameters<typeof generateText>[0], "model" | "abortSignal" | "maxRetries" | "maxOutputTokens"> & { prompt: string };

function recordUsage(metrics: GenerationMetrics, usage?: LanguageModelUsage) {
  metrics.inputTokens = usage?.inputTokens;
  metrics.outputTokens = usage?.outputTokens;
  metrics.totalTokens = usage?.totalTokens;
  metrics.reasoningTokens = usage?.outputTokenDetails.reasoningTokens;
}

async function runGeneration<T>(
  { modelId, message, signal, budget, onMetrics }: GenerationRequest,
  structured: boolean,
  generate: (options: CallOptions, metrics: GenerationMetrics) => Promise<T>,
) {
  const started = performance.now();
  const timeout = AbortSignal.timeout(45_000);
  const abortSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const metrics: GenerationMetrics = { modelId, provider: "openrouter", generationCalls: 0, durationMs: 0 };
  let status = "ok";
  try {
    const key = configuredKey();
    const catalog = await fetchCatalog(key, abortSignal);
    const model = requireFreeModel(catalog, modelId);
    if (structured && !model.structuredOutput) throw new OpenRouterError("structured_unsupported");
    if (budget && (!Number.isSafeInteger(budget.maxOutputTokens) || budget.maxOutputTokens < 1 ||
      budget.maxOutputTokens > 8192 || !Number.isSafeInteger(budget.contextBytes) || budget.contextBytes < 0 || !model.contextLength ||
      Math.max(budget.contextBytes, Buffer.byteLength(message, "utf8")) + budget.maxOutputTokens + 1024 > model.contextLength)) {
      throw new OpenRouterError("context_limit");
    }

    const openrouter = createOpenRouter({
      apiKey: key,
      baseURL: apiUrl,
      fetch: async (input, init) => {
        if (String(input) !== `${apiUrl}/chat/completions` || metrics.generationCalls !== 0) {
          throw new OpenRouterError("routing_mismatch");
        }
        metrics.generationCalls += 1;
        return fetch(input, { ...init, cache: "no-store", redirect: "error" });
      },
    });
    const value = await generate({
      model: openrouter.chat(model.id, {
        provider: { allow_fallbacks: false, require_parameters: structured, max_price: maxPrice },
        ...(model.reasoning && budget?.reasoningTokens !== undefined
          ? { reasoning: budget.reasoningTokens === 0
            ? { enabled: false, effort: "none", exclude: true }
            : { max_tokens: budget.reasoningTokens, exclude: true } }
          : {}),
      }),
      prompt: message,
      abortSignal,
      maxRetries: 0,
      maxOutputTokens: budget?.maxOutputTokens ?? 512,
    }, metrics);

    return { value, metrics };
  } catch (error) {
    const invalidOutput = NoObjectGeneratedError.isInstance(error) || NoOutputGeneratedError.isInstance(error);
    if (NoObjectGeneratedError.isInstance(error)) {
      metrics.responseModelId = error.response?.modelId;
      recordUsage(metrics, error.usage);
    }
    const safeError = error instanceof OpenRouterError ? error
      : abortSignal.aborted ? new OpenRouterError("timed_out")
      : (NoObjectGeneratedError.isInstance(error) && error.finishReason === "length") ||
          (invalidOutput && budget && (metrics.outputTokens ?? 0) >= budget.maxOutputTokens)
        ? new OpenRouterError("output_limit")
      : invalidOutput ? new OpenRouterError("invalid_output")
      : fromProviderStatus(APICallError.isInstance(error) ? error.statusCode : undefined, APICallError.isInstance(error) ? error.responseBody : undefined);
    status = safeError.code;
    metrics.quotaScope = safeError.quotaScope;
    throw safeError;
  } finally {
    metrics.durationMs = Math.round(performance.now() - started);
    console.info("[openrouter]", { ...metrics, status });
    onMetrics?.({ ...metrics, outcome: status === "ok" ? "received" : status });
  }
}

function recordResponse(
  result: Pick<Awaited<ReturnType<typeof generateText>>, "response" | "totalUsage" | "providerMetadata">,
  metrics: GenerationMetrics,
) {
  metrics.responseModelId = result.response.modelId;
  recordUsage(metrics, result.totalUsage);
  const usage = result.providerMetadata?.openrouter?.usage;
  const cost = usage && typeof usage === "object" && "cost" in usage ? usage.cost : undefined;
  if (typeof cost === "number") metrics.reportedCost = cost;

  // Some providers report the canonical slug without the routing suffix.
  const responseModel = metrics.responseModelId;
  if ((responseModel !== metrics.modelId && responseModel !== metrics.modelId.slice(0, -":free".length)) ||
      (metrics.reportedCost !== undefined && metrics.reportedCost !== 0)) {
    throw new OpenRouterError("routing_mismatch");
  }
}

export function generateFreeText(request: GenerationRequest) {
  return runGeneration(request, false, async (options, metrics) => {
    const result = await generateText(options);
    recordResponse(result, metrics);
    if (!result.text.trim()) throw new OpenRouterError("invalid_output");
    return result.text;
  });
}

export function generateFreeStructured<T>(request: GenerationRequest, schema: z.ZodType<T>) {
  return runGeneration(request, true, async (options, metrics) => {
    const result = await generateText({ ...options, output: Output.object<T>({ schema }) });
    recordResponse(result, metrics);
    return result.output;
  });
}
