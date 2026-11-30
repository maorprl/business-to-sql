import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { GET, POST } from "../src/app/api/openrouter-test/route";
import { localTestAuthority, localTestOrigin } from "../src/ai/local-test-config.mjs";
import { generateFreeStructured, generateFreeText } from "../src/ai/openrouter";
import { listFreeModels } from "../src/ai/openrouter-catalog";

vi.mock("server-only", () => ({}));

const key = "fixture-private-key-a2b3";
const freeModel = {
  id: "example/verified:free",
  name: "Verified Free",
  pricing: { prompt: "0", completion: "0.0000", request: "0", internal_reasoning: "0" },
  supported_parameters: ["structured_outputs"],
};
const input = { modelId: freeModel.id, message: "Synthetic test message" };
const api = "https://openrouter.ai/api/v1";
const testPath = "/api/openrouter-test";

function catalog(...models: unknown[]) {
  return Response.json({ data: models });
}

function completion(content: string, model = freeModel.id, cost = 0) {
  return Response.json({
    id: "gen-test", object: "chat.completion", created: 1234567, model, provider: "Example",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content } }],
    usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16, cost },
  });
}

function mockFetch(...responses: Response[]) {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  fetch.mockRejectedValue(new Error("Unexpected fetch"));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

function request(method: "GET" | "POST", overrides: Record<string, string> = {}, body: unknown = { ...input, mode: "text" }) {
  return new Request(localTestOrigin + testPath, {
    method,
    headers: {
      host: localTestAuthority,
      ...(method === "POST" ? { origin: localTestOrigin, "content-type": "application/json" } : {}),
      ...overrides,
    },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
}

beforeEach(() => {
  vi.stubEnv("OPENROUTER_API_KEY", key);
  vi.stubEnv("OPENROUTER_LOCAL_TEST", "1");
  vi.stubEnv("NODE_ENV", "development");
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("OpenRouter free-only catalog and generation", () => {
  it("lists only unique, explicitly free variants with verified zero pricing", async () => {
    const fetch = mockFetch(catalog(
      freeModel,
      { ...freeModel, id: "example/paid:free", pricing: { prompt: "0", completion: "0", request: "0.01" } },
      { ...freeModel, id: "example/unknown:free", pricing: { prompt: "0" } },
      { ...freeModel, id: "example/floating:free", pricing: { prompt: "1e-9999", completion: "0" } },
      { ...freeModel, id: "example/no-suffix" },
      { ...freeModel, id: "openrouter/free" },
      { ...freeModel, id: "example/duplicate:free" },
      { ...freeModel, id: "example/duplicate:free" },
    ));
    await expect(listFreeModels()).resolves.toEqual([{ id: freeModel.id, name: freeModel.name, structuredOutput: true }]);
    expect(fetch.mock.calls[0][0]).toBe(api + "/models/user");
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get("authorization")).toBe(`Bearer ${key}`);
  });

  it.each([
    [{ prompt: "0", completion: "0.0001" }, "model_not_free"],
    [{ prompt: "0", completion: "0", input_cache_write: "0.0001" }, "model_not_free"],
    [{ prompt: "0", completion: "unknown" }, "unknown_price"],
    [{ prompt: "0" }, "unknown_price"],
    [undefined, "unknown_price"],
  ])("rejects unsuitable pricing before any generation attempt", async (pricing, code) => {
    const fetch = mockFetch(catalog({ ...freeModel, pricing }));
    await expect(generateFreeText(input)).rejects.toMatchObject({ code });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("rejects a missing key without making a request", async () => {
    vi.stubEnv("OPENROUTER_API_KEY", " ");
    const fetch = mockFetch();
    await expect(generateFreeText(input)).rejects.toMatchObject({ code: "missing_key" });
    await expect(listFreeModels()).rejects.toMatchObject({ code: "missing_key" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("checks current pricing again instead of relying on a previous list", async () => {
    const fetch = mockFetch(catalog(freeModel), catalog({ ...freeModel, pricing: { prompt: "1", completion: "0" } }));
    await expect(listFreeModels()).resolves.toHaveLength(1);
    await expect(generateFreeText(input)).rejects.toMatchObject({ code: "model_not_free" });
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([api + "/models/user", api + "/models/user"]);
  });

  it("sends one explicit model with zero caps, bounded output, no fallback and no retries", async () => {
    const fetch = mockFetch(catalog(freeModel), completion("Hello"));
    const result = await generateFreeText(input);
    expect(result.value).toBe("Hello");
    expect(result.metrics).toMatchObject({
      generationCalls: 1, modelId: freeModel.id, responseModelId: freeModel.id, inputTokens: 12,
      outputTokens: 4, totalTokens: 16, reportedCost: 0,
    });
    expect(result.metrics.durationMs).toBeGreaterThanOrEqual(0);
    const [url, init] = fetch.mock.calls[1];
    expect(url).toBe(api + "/chat/completions");
    expect(init?.redirect).toBe("error");
    const sent = JSON.parse(String(init?.body));
    expect(sent).toMatchObject({
      model: freeModel.id,
      max_tokens: 512,
      provider: { allow_fallbacks: false, max_price: { prompt: 0, completion: 0, request: 0, image: 0, audio: 0 } },
    });
    expect(sent).not.toHaveProperty("models");
    expect(sent).not.toHaveProperty("plugins");
    expect(sent).not.toHaveProperty("route");
    expect(JSON.stringify(sent)).not.toContain(key);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([[429, "quota_exceeded"], [404, "model_unavailable"], [503, "model_unavailable"], [402, "payment_required"]] as const)(
    "maps provider status %s without another attempt", async (status, code) => {
      const fetch = mockFetch(catalog(freeModel), Response.json({ error: { message: key, code: status } }, { status }));
      await expect(generateFreeText(input)).rejects.toMatchObject({ code });
      expect(fetch).toHaveBeenCalledTimes(2);
      expect(console.info).toHaveBeenCalledWith("[openrouter]", expect.objectContaining({ generationCalls: 1, status: code }));
      expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(key);
    },
  );

  it("rejects a changed response model or a reported non-zero cost", async () => {
    const fetch = mockFetch(catalog(freeModel), completion("Reply", "example/paid"), catalog(freeModel), completion("Reply", freeModel.id, 0.01));
    await expect(generateFreeText(input)).rejects.toMatchObject({ code: "routing_mismatch" });
    await expect(generateFreeText(input)).rejects.toMatchObject({ code: "routing_mismatch" });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("requests a JSON schema through the SDK and validates valid structured output", async () => {
    const fetch = mockFetch(catalog(freeModel), completion('{"answer":"Hello"}'));
    const schema = z.strictObject({ answer: z.string() });
    const result = await generateFreeStructured(input, schema);
    expect(result.value).toEqual({ answer: "Hello" });
    const sent = JSON.parse(String(fetch.mock.calls[1][1]?.body));
    expect(sent).toMatchObject({
      response_format: { type: "json_schema", json_schema: { schema: { type: "object", required: ["answer"] } } },
      provider: { require_parameters: true, allow_fallbacks: false },
    });
  });

  it.each(['not-json', '{"answer":42}', '{"answer":"hello","extra":true}'])(
    "rejects invalid structured output without fixing or retrying it", async (body) => {
      const fetch = mockFetch(catalog(freeModel), completion(body));
      await expect(generateFreeStructured(input, z.strictObject({ answer: z.string() }))).rejects.toMatchObject({ code: "invalid_output" });
      expect(fetch).toHaveBeenCalledTimes(2);
    },
  );

  it("requires advertised structured-output support before the generation call", async () => {
    const fetch = mockFetch(catalog({ ...freeModel, supported_parameters: [] }));
    await expect(generateFreeStructured(input, z.strictObject({ answer: z.string() }))).rejects.toMatchObject({ code: "structured_unsupported" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("local test endpoint and key isolation", () => {
  it("serves safe fields to the browser and keeps the bearer key server-side", async () => {
    const fetch = mockFetch(catalog({ ...freeModel, hidden: key }), catalog(freeModel), completion("Hello"));
    const list = await GET(request("GET"));
    const output = await POST(request("POST"));
    expect(list.status).toBe(200);
    expect(output.status).toBe(200);
    expect(list.headers.get("cache-control")).toBe("no-store");
    expect(await list.text()).not.toContain(key);
    expect(await output.text()).not.toContain(key);
    expect(new Headers(fetch.mock.calls[2][1]?.headers).get("authorization")).toBe(`Bearer ${key}`);
  });

  it("sanitizes provider errors even if the upstream response contains a secret", async () => {
    mockFetch(catalog(freeModel), Response.json({ error: { code: 429, message: key } }, { status: 429 }));
    const response = await POST(request("POST"));
    const body = await response.text();
    expect(response.status).toBe(429);
    expect(body).toContain("quota_exceeded");
    expect(body).not.toContain(key);
  });

  it("requires an opt-in development launch and refuses foreign hosts, origins and forwarding", async () => {
    const fetch = mockFetch();
    expect((await POST(request("POST", { origin: "https://external.invalid" }))).status).toBe(404);
    expect((await POST(request("POST", { origin: "" }))).status).toBe(404);
    expect((await GET(request("GET", { host: "external.invalid" }))).status).toBe(404);
    expect((await GET(request("GET", { "x-forwarded-for": "192.0.2.40" }))).status).toBe(404);
    vi.stubEnv("OPENROUTER_LOCAL_TEST", "");
    expect((await GET(request("GET"))).status).toBe(404);
    vi.stubEnv("OPENROUTER_LOCAL_TEST", "1");
    vi.stubEnv("NODE_ENV", "production");
    expect((await GET(request("GET"))).status).toBe(404);
    expect((await POST(request("POST"))).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects model overrides supplied as extra fields in a request", async () => {
    const fetch = mockFetch();
    const response = await POST(request("POST", {}, { ...input, mode: "text", models: ["example/paid"] }));
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });
});
