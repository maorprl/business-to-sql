import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createFreeModelRouter } from "../src/ai/free-model-router";
import { geminiId } from "../src/ai/gemini";
import { fromProviderStatus, OpenRouterError } from "../src/ai/openrouter-errors";

vi.mock("server-only", () => ({}));

const ids = ["one/mock:free", "two/mock:free", "three/mock:free", "four/mock:free"];
const schema = z.object({ answer: z.string() });
const result = (modelId: string) => ({ value: { answer: "ok" }, metrics: { modelId, generationCalls: 1, durationMs: 1 } });
const models = (...models: string[]) => models.map(id => ({ id, name: id, structuredOutput: true, contextLength: 200_000 }));

describe("free model routing", () => {
  it("prefers Gemini, switches on model quota, and reuses the next model", async () => {
    const direct = vi.fn().mockRejectedValue(new OpenRouterError("quota_exceeded", "model"));
    const fallback = vi.fn().mockResolvedValue(result(ids[0]));
    const measure = vi.fn();
    const route = createFreeModelRouter(async () => models(geminiId, ...ids), fallback, direct);
    const request = { modelId: "auto", message: "input", onMetrics: measure };
    await route(request, schema);
    await route(request, schema);
    expect(direct).toHaveBeenCalledTimes(1);
    expect(fallback.mock.calls.map(([request]) => request.modelId)).toEqual([ids[0], ids[0]]);
    expect(measure.mock.calls.map(([metrics]) => [metrics.modelId, metrics.outcome])).toEqual([[geminiId, "quota_exceeded"], [ids[0], "received"], [ids[0], "received"]]);
  });

  it("never tries a fourth model, even across stages", async () => {
    const fallback = vi.fn()
      .mockRejectedValueOnce(new OpenRouterError("timed_out"))
      .mockResolvedValueOnce(result(ids[1]))
      .mockRejectedValueOnce(new OpenRouterError("model_unavailable"))
      .mockRejectedValue(new OpenRouterError("quota_exceeded", "unknown"));
    const route = createFreeModelRouter(async () => models(...ids), fallback);
    const request = { modelId: "auto", message: "input" };
    await route(request, schema);
    await expect(route(request, schema)).rejects.toMatchObject({ code: "quota_exceeded" });
    expect(fallback.mock.calls.map(([request]) => request.modelId)).toEqual([ids[0], ids[1], ids[1], ids[2]]);
  });

  it("stops sampling a provider on its account quota and pins manual requests", async () => {
    const fallback = vi.fn().mockRejectedValue(new OpenRouterError("quota_exceeded", "provider"));
    const discover = vi.fn(async () => models(...ids));
    const route = createFreeModelRouter(discover, fallback);
    await expect(route({ modelId: "auto", message: "input" }, schema)).rejects.toMatchObject({ quotaScope: "provider" });
    await expect(route({ modelId: ids[1], message: "input" }, schema)).rejects.toMatchObject({ quotaScope: "provider" });
    expect(fallback.mock.calls.map(([request]) => request.modelId)).toEqual(ids.slice(0, 2));
    expect(discover).toHaveBeenCalledTimes(1);
  });

  it("keeps validation and cost failures terminal", async () => {
    const fallback = vi.fn().mockRejectedValue(new OpenRouterError("routing_mismatch"));
    const route = createFreeModelRouter(async () => models(...ids), fallback);
    await expect(route({ modelId: "auto", message: "input" }, schema)).rejects.toMatchObject({ code: "routing_mismatch" });
    expect(fallback).toHaveBeenCalledTimes(1);
  });

  it("keeps ambiguous quota distinct from explicit provider and model quota", () => {
    expect(fromProviderStatus(429).quotaScope).toBe("unknown");
    expect(fromProviderStatus(429, '{"error":{"message":"free model daily limit"}}').quotaScope).toBe("provider");
    expect(fromProviderStatus(429, '{"error":{"metadata":{"provider_name":"upstream"}}}').quotaScope).toBe("model");
  });
});
