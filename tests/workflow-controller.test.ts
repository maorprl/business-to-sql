import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../src/app/api/workflow-test/route";
import { localTestAuthority, localTestOrigin } from "../src/ai/local-test-config.mjs";
import { OpenRouterError } from "../src/ai/openrouter-errors";
import { loadKnowledgeIndex } from "../src/knowledge/load.mts";
import { AnalysisSectionIdSchema, AnalysisStateSchema } from "../src/schemas";
import { workflowPhases, type WorkflowEvent } from "../src/workflow/contracts";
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
    return {
      clarification: draft.clarification ?? "",
      coverage: Object.fromEntries(AnalysisSectionIdSchema.options.map((section) => {
        const members = entries.filter((item) => item.section === section);
        const declined = members.find(({ assessment }) => assessment.status === "not-applicable")?.assessment;
        const status = declined ? "not-applicable" : members.length ? "findings" : "unreviewed";
        return [section, { status, reason: declined && "reason" in declined ? declined.reason : "" }];
      })),
      known: entries.flatMap(({ section, id, assessment }) => assessment.status === "known" && assessment.evidence[0].kind === "user"
        ? [{ section, id, valueJson: JSON.stringify(assessment.value) }] : []),
      schemaKnown: entries.flatMap(({ section, id, assessment }) => {
        if (assessment.status !== "known" || assessment.evidence[0].kind !== "schema") return [];
        const { tableId, relationshipId } = assessment.evidence[0];
        return [{ section, id, valueJson: JSON.stringify(assessment.value), tableId, relationshipId: relationshipId ?? "" }];
      }),
      derived: entries.flatMap(({ section, id, assessment }) => assessment.status === "derived" ? [{
        section, id, valueJson: JSON.stringify(assessment.value), basis: assessment.basis, basedOn: assessment.basedOn, reason: assessment.reason,
      }] : []),
      assumptions: entries.flatMap(({ section, id, assessment }) => assessment.status === "assumption" ? [{
        section, id, valueJson: JSON.stringify(assessment.value), reason: assessment.reason,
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
      decisions: draft.decisions.map((decision) => ({ ...decision, selectedAlternativeId: decision.selectedAlternativeId ?? "" })),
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

function routeRequest() {
  return new Request(localTestOrigin + "/api/workflow-test", {
    method: "POST", headers: { host: localTestAuthority, origin: localTestOrigin, "content-type": "application/json" },
    body: JSON.stringify(defaultCase.request),
  });
}

function reply(value: unknown) {
  return Response.json({
    id: "fake-generation", created: 1234567, model: fixtureModel, provider: "Example",
    choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(wireVersion(value)) } }],
    usage: { prompt_tokens: 50, completion_tokens: 12, total_tokens: 62, cost: 0 },
  });
}

function mockedRouter(modelWindow: number) {
  const apiKey = "dev05-test-key";
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("OPENROUTER_LOCAL_TEST", "1");
  vi.stubEnv("WORKFLOW_KNOWLEDGE_COMMIT", commit);
  vi.stubEnv("OPENROUTER_API_KEY", apiKey);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  const remaining = outputs(defaultCase);
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (url) => {
    if (String(url).endsWith("/models/user")) return Response.json({ data: [{
      id: fixtureModel, name: "Test", pricing: { prompt: "0", completion: "0" },
      supported_parameters: ["structured_outputs", "reasoning"], context_length: modelWindow,
    }] });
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
    const solutionSchema = JSON.parse(String(calls[2][1]?.body)).response_format.json_schema.schema;
    expect(solutionSchema.properties.decisions.items.properties.rules.items.enum).toContain("H04");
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

  it("does not expose the workflow in production", async () => {
    const { fetch } = mockedRouter(1_000_000);
    vi.stubEnv("NODE_ENV", "production");
    expect((await POST(routeRequest())).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });
});
