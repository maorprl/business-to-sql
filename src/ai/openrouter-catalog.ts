import "server-only";
import { z } from "zod";
import type { FreeModel } from "./openrouter-contracts";
import { fromProviderStatus, OpenRouterError } from "./openrouter-errors";

export const apiUrl = "https://openrouter.ai/api/v1";

const modelSchema = z.object({
  id: z.string(),
  name: z.string(),
  pricing: z.unknown(),
  supported_parameters: z.array(z.string()).optional(),
  context_length: z.unknown().optional(),
});
const catalogSchema = z.object({ data: z.array(z.unknown()) });
const pricingSchema = z.record(z.string(), z.string().regex(/^\d+(?:\.\d+)?$/));
const freeVariantId = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*:free$/;
const zeroPrice = /^0+(?:\.0+)?$/;

export function configuredKey() {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key || /[\r\n]/.test(key)) throw new OpenRouterError("missing_key");
  return key;
}

export async function fetchCatalog(apiKey: string, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(10_000);
  try {
    const response = await fetch(`${apiUrl}/models/user`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw (response.status === 429 ? new OpenRouterError("quota_exceeded", "provider") : fromProviderStatus(response.status));
    const { data } = catalogSchema.parse(await response.json());
    const records = new Map<string, unknown[]>();
    for (const row of data) {
      const parsed = modelSchema.pick({ id: true }).safeParse(row);
      if (!parsed.success) continue;
      const id = parsed.data.id;
      const matches = records.get(id) ?? [];
      matches.push(row);
      records.set(id, matches);
    }
    return records;
  } catch (error) {
    if (error instanceof OpenRouterError) throw error;
    throw new OpenRouterError(timeout.aborted || signal?.aborted ? "timed_out" : "upstream_error");
  }
}

export function requireFreeModel(catalog: Map<string, unknown[]>, id: string): FreeModel {
  const matches = catalog.get(id);
  if (!matches) throw new OpenRouterError("model_unavailable");
  if (!freeVariantId.test(id)) throw new OpenRouterError("model_not_free");

  const model = modelSchema.safeParse(matches[0]);
  if (matches.length !== 1 || !model.success) throw new OpenRouterError("unknown_price");
  const pricing = pricingSchema.safeParse(model.data.pricing);
  if (!pricing.success || pricing.data.prompt === undefined || pricing.data.completion === undefined) {
    throw new OpenRouterError("unknown_price");
  }
  if (!Object.values(pricing.data).every((value) => zeroPrice.test(value))) throw new OpenRouterError("model_not_free");
  const context = z.int().positive().safeParse(model.data.context_length);
  return {
    id,
    name: model.data.name,
    structuredOutput: model.data.supported_parameters?.includes("structured_outputs") ?? false,
    ...(context.success ? { contextLength: context.data } : {}),
    ...(model.data.supported_parameters?.includes("reasoning") ? { reasoning: true } : {}),
  };
}

export async function listFreeModels(signal?: AbortSignal) {
  const catalog = await fetchCatalog(configuredKey(), signal);
  return Array.from(catalog.keys()).flatMap((id) => {
    try {
      return [requireFreeModel(catalog, id)];
    } catch (error) {
      if (!(error instanceof OpenRouterError)) throw error;
      return [];
    }
  }).sort((first, second) => first.name.localeCompare(second.name) || first.id.localeCompare(second.id));
}
