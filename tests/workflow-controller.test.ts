import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/workflow-test/route";
import { localTestAuthority, localTestOrigin } from "../src/ai/local-test-config.mjs";
import { OpenRouterError } from "../src/ai/openrouter-errors";
import { retrieveKnowledge } from "../src/knowledge/retrieval.mts";
import { buildPrompt } from "../src/workflow/prompts";
import { retrieveSolutionKnowledge } from "../src/workflow/solution-knowledge";
import { loadKnowledgeIndex } from "../src/knowledge/load.mts";
import { AnalysisStateSchema } from "../src/schemas";
import { workflowPhases, type WorkflowEvent } from "../src/workflow/contracts";
import { ruleAliases } from "../src/workflow/wire";
import { runWorkflow } from "../src/workflow/controller";
import { fixtureModel, workflowCases, type WorkflowCase } from "./fixtures/workflow-cases";

vi.mock("server-only", () => ({}));
const commit = "5fe051455bcd827af543bdf93825bb55c8d883e5";
const index = loadKnowledgeIndex({ commit });
const defaultCase = workflowCases[0];
const metrics = { modelId: fixtureModel, generationCalls: 1, durationMs: 200, totalTokens: 100, reportedCost: 0 };

function outputs(fixture: WorkflowCase) {
  return [
    { analysis: fixture.analysis, clarification: null },
    { matches: fixture.matches, blockingIssue: null },
    fixture.draft,
  ];
}

function wireVersion(value: unknown) {
  if (typeof value !== "object" || value === null) return value;
  if ("analysis" in value) {
    const draft = value as { clarification: string | null; analysis: WorkflowCase["analysis"] };
    const entries = Object.entries(draft.analysis.sections).flatMap(([section, items]) => (items ?? []).map(({ id, assessment }) => ({ section, id, assessment })));
    function valueJson(value: unknown) {
      if (typeof value === "object" && value !== null && "cardinality" in value) {
        const cardinality = value.cardinality as { status: string; evidence?: { kind: string; relationshipId?: string }[] };
        const relationshipId = cardinality.evidence?.find((ref) => ref.kind === "schema")?.relationshipId;
        if (cardinality.status === "known" && relationshipId) {
          return JSON.stringify({ ...value, cardinality: { status: "declared", relationshipId } });
        }
      }
      return JSON.stringify(value);
    }
    return {
      clarification: draft.clarification ?? "",
      notApplicable: entries.flatMap(({ section, assessment }) => assessment.status === "not-applicable" ? [{ section, reason: assessment.reason }] : []),
      known: entries.flatMap(({ section, id, assessment }) => assessment.status === "known" && assessment.evidence[0].kind === "user"
        ? [{ section, id, valueJson: valueJson(assessment.value) }] : []),
      schemaKnown: entries.flatMap(({ section, id, assessment }) => {
        if (assessment.status !== "known" || assessment.evidence[0].kind !== "schema") return [];
        const { tableId, relationshipId } = assessment.evidence[0];
        return [{ section, id, valueJson: valueJson(assessment.value), tableId, relationshipId: relationshipId ?? "" }];
      }),
      derived: entries.flatMap(({ section, id, assessment }) => assessment.status === "derived" ? [{
        section, id, valueJson: valueJson(assessment.value), basis: assessment.basis, basedOn: assessment.basedOn, reason: assessment.reason,
      }] : []),
      assumptions: entries.flatMap(({ section, id, assessment }) => assessment.status === "assumption" ? [{
        section, id, valueJson: valueJson(assessment.value), reason: assessment.reason,
      }] : []),
      missing: entries.flatMap(({ section, id, assessment }) => assessment.status === "missing" ? [{ section, id, reason: assessment.reason }] : []),
    };
  }
  if ("matches" in value) {
    const draft = value as { blockingIssue: string | null; matches: WorkflowCase["matches"] };
    return { blockingIssue: draft.blockingIssue ?? "", matches: draft.matches.map((match) => ({ ...match, patternId: match.patternId ?? "" })) };
  }
  if ("operations" in value) {
    const draft = value as WorkflowCase["draft"];
    return {
      blockingIssue: draft.blockingIssue ?? "", operations: draft.operations,
      decisions: draft.decisions.map(({ selectedAlternativeId, ...decision }) => ({
        ...decision,
        rules: [...ruleAliases(decision.rules).keys()],
        alternatives: decision.alternatives.map((alternative) => ({ ...alternative, selected: alternative.id === selectedAlternativeId, rules: [...ruleAliases(alternative.rules).keys()] })),
      })),
      sqlKind: draft.sql?.kind ?? "none", query: draft.sql?.query ?? "", why: draft.sql?.why ?? "",
      assumptions: draft.sql?.assumptions ?? [], clauses: draft.sql?.clauses ?? [],
    };
  }
  return value;
}

function model(...values: unknown[]) {
  const generate = vi.fn<NonNullable<Parameters<typeof runWorkflow>[1]["generate"]>>();
  for (const value of values) generate.mockResolvedValueOnce({ value: wireVersion(value), metrics });
  generate.mockRejectedValue(new Error("An unexpected model call was attempted"));
  return generate;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("workflow over knowledge retrieval and DEV-02 state", () => {
  it.each(workflowCases)("validates and exposes $name", async (fixture) => {
    const generate = model(...outputs(fixture));
    const events: WorkflowEvent[] = [];
    const result = await runWorkflow(fixture.request, { index, generate, emit: (event) => events.push(event) });

    expect(generate).toHaveBeenCalledTimes(3);
    expect(events.flatMap((event) => event.type === "progress" ? [event.phase] : [])).toEqual(workflowPhases);
    expect(result.measurements.map(({ stage }) => stage)).toEqual(["analysis", "recognition", "solution"]);
    expect(result.measurements.every(({ contextBytes, knowledgeBytes }) => contextBytes > knowledgeBytes && knowledgeBytes > 0)).toBe(true);
    expect(new Set(result.measurements.map(({ outputBudget }) => outputBudget)).size).toBe(3);
    expect(result.state.knowledge.commit).toBe(commit);
    expect(result.knowledgeVersion).toBe(index.version);
    expect(AnalysisStateSchema.safeParse(result.state).success).toBe(true);
    if (result.state.status !== "complete") throw new Error("Expected complete state");
    const { state } = result;
    for (const key of fixture.expectedSql) expect(state.sql.query).toContain(key);
    expect(state.sql.kind).toBe(fixture.request.dataSchema ? "schema-adapted" : "conditional-example");
    for (const clause of state.sql.clauses) expect(state.sql.query.slice(clause.start, clause.end)).toBe(clause.excerpt);
    const flow = state.visualExplanation.views[0];
    if (flow.kind !== "solution-flow") throw new Error("Expected a solution flow");
    expect(flow.nodes.map(({ id, dependencies }) => ({ id, dependencies })))
      .toEqual(state.plan.operations.map(({ id, dependencies }) => ({ id, dependencies })));
    expect(state.visualExplanation.solution.solutionId).toBe(state.sql.id);
    expect(state.validation.checks.find(({ method }) => method === "offline-execution")?.status).toBe("not-run");
    expect(generate.mock.calls[0][0].message).toContain(index.guidance.analysis[0].content);
    expect(generate.mock.calls[1][0].message).toContain("F4-P07");
    if (fixture.retrievedRule) expect(generate.mock.calls[2][0].message).toContain(fixture.retrievedRule);
  });

  it("rejects fabricated schema relationships and conflicting analysis dispositions", async () => {
    const ranking = workflowCases.find(({ name }) => name.startsWith("JOIN"));
    if (!ranking) throw new Error("Missing JOIN fixture");
    const wire = wireVersion(outputs(ranking)[0]) as {
      known: { section: string; valueJson: string }[];
      schemaKnown: { section: string; valueJson: string }[];
      notApplicable: { section: string; reason: string }[];
    };
    const relation = [...wire.known, ...wire.schemaKnown].find(({ section }) => section === "2.3");
    if (!relation) throw new Error("Missing relationship finding");
    const original = relation.valueJson;
    relation.valueJson = JSON.stringify({ ...JSON.parse(original), cardinality: { status: "declared", relationshipId: "fabricated" } });
    const fabricated = model();
    fabricated.mockResolvedValueOnce({ value: wire, metrics });
    await expect(runWorkflow(ranking.request, { index, generate: fabricated })).rejects.toMatchObject({ phase: "analysis", code: "invalid_output" });
    relation.valueJson = original;
    wire.notApplicable.push({ section: "2.3", reason: "Conflicts with the declared relationship" });
    const conflicting = model();
    conflicting.mockResolvedValueOnce({ value: wire, metrics });
    await expect(runWorkflow(ranking.request, { index, generate: conflicting })).rejects.toMatchObject({ phase: "analysis", code: "invalid_output" });
  });
  it("reports why required sections are missing without allowing a solution", async () => {
    const analysis = structuredClone(defaultCase.analysis);
    const omitted = ["1.1", "2.2", "3.1", "4.1"] as const;
    for (const section of omitted) delete analysis.sections[section];
    const generate = model({ analysis, clarification: null }, { analysis, clarification: null });
    await expect(runWorkflow({ ...defaultCase.request, question: "כמה חברות יש עם השקעות" }, { index, generate })).rejects.toMatchObject({
      phase: "analysis", code: "invalid_output",
      details: expect.arrayContaining(omitted.map(section => expect.stringContaining(`analysis.sections.${section}: סעיף חובה חסר`))),
    });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0].message).toContain('"coverageCorrection":["1.1","2.2","3.1","4.1"]');
  });

  it("returns clarification with partial state and no subsequent call", async () => {
    const generate = model({
      analysis: {
        methodologyVersion: "1.4", coverage: "partial",
        sections: { "4.1": [{ id: "metric", assessment: { status: "missing", reason: "Metric undefined" } }] },
      },
      clarification: "Which metric defines performance?",
    });
    const result = await runWorkflow({ ...defaultCase.request, question: "Calculate our performance" }, { index, generate });
    expect(result.stoppingReason).toBe("Which metric defines performance?");
    expect(result.state.status).toBe("partial");
    expect(result.state.sql).toBeUndefined();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("returns an explicit blocking reason at solution stage without publishing SQL", async () => {
    const [analysis, recognition] = outputs(defaultCase);
    const generate = model(analysis, recognition, {
      decisions: [], operations: [], sql: null, blockingIssue: "The output depends on an unknown condition.",
    });
    const result = await runWorkflow(defaultCase.request, { index, generate });
    expect(result).toMatchObject({ state: { status: "partial" }, stoppingReason: "The output depends on an unknown condition." });
    expect(result.state.sql).toBeUndefined();
  });

  it("stops after a quota failure and emits attempted call metrics", async () => {
    const [analysis] = outputs(defaultCase);
    const generate = model(analysis);
    generate.mockImplementationOnce(async (request) => {
      request.onMetrics?.(metrics);
      throw new OpenRouterError("quota_exceeded");
    });
    const events: WorkflowEvent[] = [];
    await expect(runWorkflow(defaultCase.request, { index, generate, emit: (event) => events.push(event) }))
      .rejects.toMatchObject({ code: "quota_exceeded", phase: "recognition" });
    expect(generate).toHaveBeenCalledTimes(2);
    expect(events.filter(({ type }) => type === "measurement")).toHaveLength(2);
    expect(events.find(({ type }) => type === "checkpoint")).toMatchObject({
      result: { state: { status: "partial" } },
    });
  });

  it("rejects invalid provider JSON and unknown analysis sources", async () => {
    const malformed = model();
    malformed.mockResolvedValueOnce({ value: { invalid: true }, metrics });
    await expect(runWorkflow(defaultCase.request, { index, generate: malformed })).rejects.toMatchObject({ code: "invalid_output", phase: "analysis" });

    const joined = workflowCases[3];
    const analysis = structuredClone(joined.analysis);
    const relationship = analysis.sections["2.3"]?.[0].assessment;
    if (!relationship || !("value" in relationship) || relationship.value.cardinality.status !== "known") {
      throw new Error("Fixture must contain known cardinality");
    }
    relationship.value.cardinality.evidence = [{ kind: "methodology", source: { path: "docs/fake.md", anchor: "L1" } }];
    await expect(runWorkflow(joined.request, { index, generate: model({ analysis, clarification: null }) }))
      .rejects.toMatchObject({ code: "invalid_reference", phase: "analysis" });
  });

  it("rejects ambiguous alternative selections without changing internal decision validation", async () => {
    const [analysis, matches] = outputs(defaultCase);
    const first = defaultCase.draft.decisions[0];
    const duplicate = { ...first.alternatives[0], id: "another" };
    const invalid = {
      ...defaultCase.draft,
      decisions: [{ ...first, alternatives: [...first.alternatives, duplicate] }],
    };
    const wire = wireVersion(invalid) as { decisions: { alternatives: { selected: boolean }[] }[] };
    wire.decisions[0].alternatives[1].selected = true;
    const generate = model(analysis, matches);
    generate.mockResolvedValueOnce({ value: wire, metrics });
    await expect(runWorkflow(defaultCase.request, { index, generate })).rejects.toMatchObject({ phase: "decisions", code: "invalid_output" });
  });
  it("rejects unregistered rule IDs and SQL excerpts that do not match", async () => {
    const [analysis, recognition] = outputs(defaultCase);
    const draft = structuredClone(defaultCase.draft);
    const unknownRule = { ...draft, decisions: [{ ...draft.decisions[0], rules: ["H99"] }] };
    await expect(runWorkflow(defaultCase.request, { index, generate: model(analysis, recognition, unknownRule) }))
      .rejects.toMatchObject({ code: "invalid_output", phase: "decisions" });
    if (!draft.sql) throw new Error("Fixture must contain SQL");
    draft.sql.clauses[0].excerpt = "HAVING false";
    await expect(runWorkflow(defaultCase.request, { index, generate: model(analysis, recognition, draft) }))
      .rejects.toMatchObject({ code: "invalid_output", phase: "sql" });
  });

  it("rejects recognized patterns that reference a missing finding", async () => {
    const [analysis] = outputs(defaultCase);
    const matches = structuredClone(defaultCase.matches);
    matches[0].findingIds = ["missing-finding"];
    await expect(runWorkflow(defaultCase.request, { index, generate: model(analysis, { matches, blockingIssue: null }) }))
      .rejects.toMatchObject({ code: "invalid_output", phase: "recognition" });
  });
});

function routeRequest(payload: unknown = defaultCase.request) {
  return new Request(localTestOrigin + "/api/workflow-test", {
    method: "POST", headers: { host: localTestAuthority, origin: localTestOrigin, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

function reply(value: unknown) {
  return Response.json({
    id: "fake-generation", created: 1234567, model: fixtureModel, provider: "Example",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(wireVersion(value)) } }],
    usage: { prompt_tokens: 50, completion_tokens: 12, total_tokens: 62, cost: 0 },
  });
}

function mockedRouter(modelWindow: number, failCall?: number) {
  const apiKey = "dev05-test-key";
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("OPENROUTER_LOCAL_TEST", "1");
  vi.stubEnv("WORKFLOW_KNOWLEDGE_COMMIT", commit);
  vi.stubEnv("OPENROUTER_API_KEY", apiKey);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  const remaining = outputs(defaultCase);
  let generations = 0;
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (url) => {
    if (String(url).endsWith("/models/user")) return Response.json({ data: [{
      id: fixtureModel, name: "Test", pricing: { prompt: "0", completion: "0" },
      supported_parameters: ["structured_outputs", "reasoning"], context_length: modelWindow,
    }] });
    generations += 1;
    if (failCall === generations) return Response.json({ error: { message: "Rate limit" } }, { status: 429 });
    if (!remaining.length) throw new Error("Unexpected completion");
    return reply(remaining.shift());
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, apiKey };
}

describe("local workflow endpoint with the real adapter and mocked HTTP", () => {
  it("streams progression and a validated answer with all OpenRouter safeguards", async () => {
    const { fetch, apiKey } = mockedRouter(1_000_000);
    const response = await POST(routeRequest());
    const raw = await response.text();
    expect(response.headers.get("content-type")).toContain("application/x-ndjson");
    expect(raw).not.toContain(apiKey);
    const events = raw.trim().split("\n").map((line) => JSON.parse(line) as WorkflowEvent);
    expect(events.at(-1)?.type).toBe("result");
    const calls = fetch.mock.calls.filter(([url]) => String(url).endsWith("/chat/completions"));
    expect(calls).toHaveLength(3);
    expect(fetch).toHaveBeenCalledTimes(6);
    const solutionBody = JSON.parse(String(calls[2][1]?.body));
    expect(solutionBody.messages.at(-1).content).toContain('"allowedMatches":{"D12":["match"]}');
    const solutionSchema = solutionBody.response_format.json_schema.schema;
    expect(solutionSchema.properties.decisions.items.properties.rules.items.enum).toContain("H04");
    const operation = solutionSchema.properties.operations.items.properties;
    expect(operation.sourceIds.items.enum).toEqual(["orders-source"]);
    expect(operation.inputFindingIds.items.enum).toContain("condition");
    expect(operation.inputFindingIds.items.enum).not.toContain("na-1.3");
    expect(operation.calculationIds.maxItems).toBe(0);
    expect(calls.map(([, init]) => JSON.parse(String(init?.body)).max_tokens)).toEqual([5400, 2600, 7600]);
    expect(calls.map(([, init]) => JSON.parse(String(init?.body)).reasoning)).toEqual([
      { enabled: false, effort: "none", exclude: true },
      { enabled: false, effort: "none", exclude: true },
      { max_tokens: 1024, exclude: true },
    ]);
    for (const [, init] of calls) {
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ model: fixtureModel, provider: { allow_fallbacks: false, max_price: { prompt: 0, completion: 0 } } });
      expect(body).not.toHaveProperty("models");
    }
  });

  it("reports a context budget failure without trimming or sending a model request", async () => {
    const { fetch } = mockedRouter(1024);
    const raw = await (await POST(routeRequest())).text();
    expect(raw).toContain('"code":"context_limit"');
    expect(raw).toContain('"generationCalls":0');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([2, 3])("resumes only unvalidated work after generation %i fails", async (failedCall) => {
    const { fetch } = mockedRouter(1_000_000, failedCall);
    async function feed(payload: unknown) {
      const raw = await (await POST(routeRequest(payload))).text();
      return raw.trim().split("\n").map((line) => JSON.parse(line) as WorkflowEvent);
    }
    const failed = await feed(defaultCase.request);
    expect(failed.at(-1)).toMatchObject({ type: "error", code: "quota_exceeded" });
    const checkpoint = failed.findLast((event) => event.type === "checkpoint");
    if (checkpoint?.type !== "checkpoint" || !checkpoint.resumeToken) throw new Error("Missing resumable validation");
    const input = { ...defaultCase.request, resumeToken: checkpoint.resumeToken };
    const callsBefore = fetch.mock.calls.length;
    expect((await POST(routeRequest({ ...input, question: "A different question" }))).status).toBe(409);
    expect((await POST(routeRequest({ ...input, modelId: "example/other:free" }))).status).toBe(409);
    expect((await POST(routeRequest({ ...input, dataSchema: workflowCases.find((fixture) => fixture.request.dataSchema)?.request.dataSchema }))).status).toBe(409);
    vi.stubEnv("WORKFLOW_KNOWLEDGE_COMMIT", "f".repeat(40));
    expect((await feed(input)).at(-1)).toMatchObject({ type: "error", code: "checkpoint_stale" });
    expect(fetch.mock.calls).toHaveLength(callsBefore);
    vi.stubEnv("WORKFLOW_KNOWLEDGE_COMMIT", commit);
    const resumed = await feed(input);
    expect(resumed.filter(({ type }) => type === "measurement")).toHaveLength(4 - failedCall);
    expect(resumed.at(-1)).toMatchObject({ type: "result", result: { state: { id: checkpoint.result.state.id, status: "complete" }, measurements: expect.arrayContaining([expect.objectContaining({ metrics: expect.objectContaining({ generationCalls: 1 }) })]) } });
    const completed = resumed.at(-1);
    if (completed?.type !== "result") throw new Error("Missing completed result");
    expect(completed.result.measurements).toHaveLength(4);
    expect((await POST(routeRequest(input))).status).toBe(409);
  });
  it("restricts the Preview API to its Vercel host and resumes an encrypted checkpoint on a fresh instance", async () => {
    const { fetch } = mockedRouter(1_000_000, 3);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("ALPHA_ENABLED", "1");
    vi.stubEnv("VERCEL_URL", "example.vercel.app");
    vi.stubEnv("ALPHA_CHECKPOINT_KEY", "a1".repeat(32));
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", commit);
    const origin = "https://example.vercel.app";
    function preview(payload: unknown, overrides?: Record<string, string>) {
      return new Request(origin + "/api/workflow-test", { method: "POST",
        headers: { origin, host: "example.vercel.app", "content-type": "application/json", ...overrides },
        body: JSON.stringify(payload),
      });
    }
    async function read(response: Response) {
      return (await response.text()).trim().split("\n").map((line) => JSON.parse(line) as WorkflowEvent);
    }
    expect((await POST(preview(defaultCase.request, { host: "custom.example" }))).status).toBe(404);
    expect((await POST(preview(defaultCase.request, { origin: "https://elsewhere.example" }))).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
    const failed = await read(await POST(preview(defaultCase.request)));
    const checkpoint = failed.findLast((event) => event.type === "checkpoint");
    if (checkpoint?.type !== "checkpoint" || !checkpoint.resumeToken) throw new Error("Missing portable checkpoint");
    const payload = { ...defaultCase.request, resumeToken: checkpoint.resumeToken };
    expect(failed.at(-1)).toMatchObject({ code: "quota_exceeded" });
    expect(checkpoint.resumeToken).not.toContain(defaultCase.request.question);

    vi.resetModules();
    const { POST: fresh } = await import("../src/app/api/workflow-test/route");
    const changedToken = (payload.resumeToken.startsWith("A") ? "B" : "A") + payload.resumeToken.slice(1);
    expect((await fresh(preview({ ...payload, resumeToken: changedToken }))).status).toBe(409);
    expect((await fresh(preview({ ...payload, question: "Changed request" }))).status).toBe(409);
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "b".repeat(40));
    expect((await read(await fresh(preview(payload)))).at(-1)).toMatchObject({ code: "checkpoint_stale" });
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", commit);
    const resumed = await read(await fresh(preview(payload)));
    expect(resumed.filter(({ type }) => type === "measurement")).toHaveLength(1);
    expect(resumed.at(-1)).toMatchObject({
      type: "result", result: { state: { status: "complete", id: checkpoint.result.state.id } },
    });
  });
  it("does not expose the workflow in production", async () => {
    const { fetch } = mockedRouter(1_000_000);
    vi.stubEnv("NODE_ENV", "production");
    expect((await POST(routeRequest())).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("focused solution retrieval", () => {
  it.each(workflowCases)("reduces context without dropping linked decision material for $name", (fixture) => {
    const patterns = fixture.matches.flatMap((match) => match.patternId ? [match.patternId] : []);
    const decisions = fixture.matches.flatMap((match) => match.decisionItemIds);
    const sections = Object.entries(fixture.analysis.sections)
      .filter(([, findings]) => findings?.some(({ assessment }) => assessment.status !== "not-applicable"))
      .map(([id]) => id);
    const baseline = retrieveKnowledge(index, { stage: "solution", ids: [...patterns, ...decisions], sectionIds: sections });
    const focus = retrieveSolutionKnowledge(index, patterns, decisions, sections);
    const byteLength = (bundle: typeof focus) => buildPrompt("solution", bundle, {}).knowledgeBytes;
    const included = focus.entries.map(({ id }) => id);
    expect(included).toEqual(expect.arrayContaining([...patterns, ...decisions]));
    expect(included.length).toBeLessThan(baseline.entries.length);
    expect(byteLength(focus)).toBeLessThan(byteLength(baseline));
    if (fixture.retrievedRule) expect(included).toContain(fixture.retrievedRule);
    if (patterns.includes("F5-P05")) expect(included).toEqual(expect.arrayContaining(["F5-R11", "A19", "H03"]));
    if (patterns.includes("F4-P07")) expect(included).toEqual(expect.arrayContaining(["F4-R12", "H05"]));
  });
});
