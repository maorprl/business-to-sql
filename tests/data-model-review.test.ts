import { describe, expect, it } from "vitest";
import {
  AnalysisStateSchema, createAnalysisStateSchema, ProblemAnalysisSchema, VisualExplanationSchema,
  type AnalysisState, type Decision, type TrustedVisualObservation,
} from "../src/schemas";
import { aggregationWithoutSchema, regionalCustomerRanking } from "./fixtures/analysis-states";

type CompleteState = Extract<AnalysisState, { status: "complete" }>;
const full = (): CompleteState => structuredClone(regionalCustomerRanking);

function invalid(result: ReturnType<typeof AnalysisStateSchema.safeParse> | ReturnType<typeof ProblemAnalysisSchema.safeParse>, message: string) {
  expect(result.success).toBe(false);
  if (!result.success) expect(result.error.issues.some((issue) => issue.message.includes(message))).toBe(true);
}

function openPreference(id: string, selected: boolean): Decision {
  return {
    ...regionalCustomerRanking.decisions[1],
    id, status: "open-preference", selectedAlternativeId: selected ? "rank" : undefined, dependencies: [],
    alternatives: [
      ...regionalCustomerRanking.decisions[1].alternatives,
      { id: "other", status: "applicable", components: ["Equivalent ranking plan"], reason: "Equivalent under the supplied constraints", rules: [] },
    ],
  };
}

describe("review regressions: open decisions", () => {
  it.each(["undetermined", "blocked", "coverage-gap"] as const)("rejects an unreferenced %s decision even if omitted from the plan", (status) => {
    const state = full();
    state.decisions.push({
      ...state.decisions[1], id: "open-requirement", status, selectedAlternativeId: undefined, dependencies: [],
    });
    invalid(AnalysisStateSchema.safeParse(state), "Unrecorded open decision");
    state.plan.unresolvedDecisionIds = ["open-requirement"];
    invalid(AnalysisStateSchema.safeParse(state), "material unresolved decision");
  });

  it("requires used open preferences to be recorded, even with an applicable selection", () => {
    const state = full();
    state.decisions.push(openPreference("preference", true));
    state.decisions[1].dependencies = ["preference"];
    invalid(AnalysisStateSchema.safeParse(state), "Unrecorded open decision");
    state.plan.unresolvedDecisionIds = ["preference"];
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });

  it("rejects a dependency on an unselected preference through another decision", () => {
    const state = full();
    state.decisions.push(openPreference("preference", false));
    state.decisions.push({ ...state.decisions[1], id: "intermediate-decision", dependencies: ["preference"] });
    state.decisions[1].dependencies = ["intermediate-decision"];
    state.plan.unresolvedDecisionIds = ["preference"];
    invalid(AnalysisStateSchema.safeParse(state), "without an applicable selection: preference");
    state.decisions[1].dependencies = ["count-method"];
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });

  it("permits a partial plan that records a blocking decision", () => {
    const state: AnalysisState = { ...full(), status: "partial", sql: undefined, visualExplanation: undefined, validation: undefined };
    if (!state.plan) throw new Error("Fixture must contain a plan");
    state.plan.status = "partial";
    state.decisions.push({ ...state.decisions[0], id: "need-clarification", status: "undetermined", selectedAlternativeId: undefined });
    state.plan.unresolvedDecisionIds = ["need-clarification"];
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });
});

describe("review regressions: reference integrity", () => {
  it.each(["missing", "not-applicable"] as const)("allows %s findings as trace and rejects them as operational input", (status) => {
    const state = full();
    state.analysis.sections["1.3"] = [{ id: "note", assessment: { status, reason: "No presentation ordering established" } }];
    const operation = state.plan.operations[0];
    operation.findingIds.push("note");
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
    operation.inputFindingIds.push("note");
    invalid(AnalysisStateSchema.safeParse(state), "Unknown reference: note");
  });

  it.each(["2.1", "3.1", "4.1"] as const)("rejects value-bearing analysis links to unavailable entries in %s", (section) => {
    const state = full();
    const sections = state.analysis.sections;
    if (section === "2.1") sections[section] = [{ id: "customers", assessment: { status: "missing", reason: "Source unknown" } }];
    if (section === "3.1") {
      sections[section] = [{ id: "condition", assessment: { status: "missing", reason: "Condition unknown" } }];
      sections["3.2"] = [{ id: "level", assessment: {
        status: "assumption", reason: "Possible check", value: { conditionId: "condition", level: "Customer", calculationIds: [] },
      } }];
    }
    if (section === "4.1") sections[section] = [{ id: "count-calc", assessment: { status: "not-applicable", reason: "No count" } }];
    invalid(ProblemAnalysisSchema.safeParse(state.analysis), "Unknown reference:");
  });

  it("rejects an assumption-dependent calculation in schema-adapted SQL and permits it in conditional SQL", () => {
    const state = full();
    const assessment = state.analysis.sections["4.1"]?.[0].assessment;
    if (!assessment || !("value" in assessment)) throw new Error("Fixture must contain a calculation");
    state.analysis.sections["4.1"]![0].assessment = {
      status: "derived", basis: "assumption", basedOn: ["population-assumption"], value: assessment.value, reason: "Uses tentative population",
    };
    state.analysis.sections["2.5"]?.push({ id: "population-assumption", assessment: {
      status: "assumption", reason: "Scope remains provisional", value: { population: "All customers", availability: "existing", sourceIds: ["customers"] },
    } });
    state.validation.assumptionFindingIds = ["population-assumption", "count-calc"];
    invalid(AnalysisStateSchema.safeParse(state), "Unknown reference: count-calc");
    const { schemaId, ...sql } = regionalCustomerRanking.sql;
    expect(schemaId).toBe(state.dataSchema?.id);
    state.sql = { ...sql, kind: "conditional-example", assumptions: ["The population includes all customers."] };
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });
});

describe("review regressions: evidence and derivation", () => {
  it.each(["order-grain-unknown", "not-applicable"] as const)("rejects a value derived using unavailable input %s", (input) => {
    const analysis: AnalysisState["analysis"] = structuredClone(aggregationWithoutSchema.analysis);
    analysis.sections["1.3"] = [{ id: "not-applicable", assessment: { status: "not-applicable", reason: "No ordering" } }];
    const assessment = analysis.sections["4.1"]?.[0].assessment;
    if (assessment?.status !== "derived") throw new Error("Fixture must contain a derivation");
    assessment.basedOn = [input];
    invalid(ProblemAnalysisSchema.safeParse(analysis), `Unknown reference: ${input}`);
  });

  it("propagates assumptions across a multi-step derivation", () => {
    const analysis: AnalysisState["analysis"] = structuredClone(aggregationWithoutSchema.analysis);
    const calculation = analysis.sections["4.1"]?.[0].assessment;
    if (calculation?.status !== "derived") throw new Error("Fixture must contain a derivation");
    calculation.basedOn = ["order-source"];
    calculation.basis = "assumption";
    analysis.sections["4.2"] = [{ id: "population", assessment: {
      status: "derived", basis: "known", basedOn: ["monthly-count"], reason: "Uses the derived count",
      value: { calculationId: "monthly-count", population: "Orders" },
    } }];
    invalid(ProblemAnalysisSchema.safeParse(analysis), "Derived basis must reflect");
    const population = analysis.sections["4.2"][0].assessment;
    if (population.status !== "derived") throw new Error("Fixture must contain a derivation");
    population.basis = "assumption";
    expect(ProblemAnalysisSchema.safeParse(analysis).success).toBe(true);
  });

  it("checks nested cardinality evidence for the exact declared relationship", () => {
    const state = full();
    const assessment = state.analysis.sections["2.3"]?.[0].assessment;
    if (!assessment || !("value" in assessment) || assessment.value.cardinality.status !== "known") {
      throw new Error("Fixture must contain known cardinality");
    }
    const cardinality = assessment.value.cardinality;
    cardinality.evidence = [{ kind: "schema", tableId: "customers-table" }];
    invalid(AnalysisStateSchema.safeParse(state), "evidence must identify the declared relationship");
    cardinality.evidence = [{ kind: "methodology", source: { path: "docs/sql-decision-framework/README.md", anchor: "cardinality" } }];
    invalid(AnalysisStateSchema.safeParse(state), "requires evidence about these sources");
    cardinality.evidence = [{ kind: "user", messageId: "missing-message" }];
    invalid(AnalysisStateSchema.safeParse(state), "Unknown reference: missing-message");
    cardinality.evidence = [{ kind: "schema", tableId: "customers-table", relationshipId: "orders-customer" }];
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });

  it("checks nested derivation references and rejects cycles involving the enclosing relationship", () => {
    const state = full();
    const assessment = state.analysis.sections["2.3"]?.[0].assessment;
    if (!assessment || !("value" in assessment)) throw new Error("Fixture must contain a relationship");
    assessment.value.cardinality = {
      status: "derived", basis: "known", value: "1:N", basedOn: ["missing-evidence"], reason: "Derive from supplied facts",
    };
    invalid(ProblemAnalysisSchema.safeParse(state.analysis), "Unknown dependency: missing-evidence");
    assessment.value.cardinality.basedOn = ["customers-orders"];
    invalid(ProblemAnalysisSchema.safeParse(state.analysis), "contain a cycle");
    assessment.value.cardinality.basedOn = ["customer-source-grain", "order-source-grain"];
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });

  it("does not upgrade assumed relationships or assumed nested cardinality to known", () => {
    const state = full();
    const relationship = state.analysis.sections["2.3"]?.[0];
    if (!relationship || !("value" in relationship.assessment)) throw new Error("Fixture must contain a relationship");
    const value = relationship.assessment.value;
    relationship.assessment = { status: "assumption", value, reason: "Hypothetical relationship" };
    invalid(ProblemAnalysisSchema.safeParse(state.analysis), "Cardinality cannot be known for an assumed relationship");

    relationship.assessment = { status: "known", value, evidence: [{ kind: "user", messageId: "message-1" }] };
    value.cardinality = { status: "assumption", value: "1:N", reason: "Multiplicity has not been supplied" };
    const view = state.visualExplanation.views.find((view) => view.kind === "erd");
    if (!view) throw new Error("Fixture must contain an ERD");
    view.relationships[0].basis = { kind: "finding", findingId: "customers-orders" };
    invalid(AnalysisStateSchema.safeParse(state), "Known cardinality must match");
    view.relationships[0].cardinality = { status: "unknown", reason: "Cardinality has not been established" };
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });
});

describe("review regressions: visuals", () => {
  it("requires an explicit partial graph and preserves dependencies between shown operations", () => {
    const state = full();
    const flow = state.visualExplanation.views.find((view) => view.kind === "solution-flow");
    if (!flow) throw new Error("Fixture must contain a flow");
    const [count, rank] = flow.nodes;
    flow.nodes = [{ ...count }, { ...rank, dependencies: [] }];
    invalid(AnalysisStateSchema.safeParse(state), "Missing depicted operation dependency");
    flow.coverage = { kind: "partial", reason: "Show only the upstream aggregation" };
    invalid(AnalysisStateSchema.safeParse(state), "Missing depicted operation dependency");
    flow.nodes = [count];
    flow.operationIds = ["count-orders"];
    flow.decisionIds = ["count-method"];
    flow.clauseIds = ["counts-clause"];
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
    flow.coverage = { kind: "complete" };
    invalid(AnalysisStateSchema.safeParse(state), "Complete graph must include every plan operation");
  });

  it("requires edges between displayed calculations even within one SQL operation", () => {
    const state = full();
    const graph = state.visualExplanation.views.find((view) => view.kind === "dependency-graph");
    if (!graph) throw new Error("Fixture must contain a dependency graph");
    const [cte, rank] = graph.nodes;
    state.plan.operations[1].calculationIds.push("count-calc");
    graph.nodes = [cte, rank, { id: "count-calc-node", kind: "calculation", label: "Count", operationId: "rank-customers", calculationId: "count-calc", dependencies: [] }];
    invalid(AnalysisStateSchema.safeParse(state), "Missing depicted calculation dependency");
    rank.dependencies.push("count-calc-node");
    expect(AnalysisStateSchema.safeParse(state).success).toBe(true);
  });

  it("rejects untrusted actual claims, validates trusted rows and prevents stale replay", () => {
    const state = full();
    const view = state.visualExplanation.views.find((view) => view.kind === "transformation");
    if (!view) throw new Error("Fixture must contain a transformation");
    const trusted = structuredClone({
      id: "observation-1", viewId: view.id, operationIds: view.operationIds,
      solution: state.visualExplanation.solution, source: "offline-execution",
      before: view.example.before, after: view.example.after,
    } satisfies TrustedVisualObservation);
    const forged = { ...view, example: { ...view.example, origin: { kind: "actual", label: "Real", evidence: "Claimed by the model" } } };
    expect(VisualExplanationSchema.safeParse({ ...state.visualExplanation, views: [forged] }).success).toBe(false);
    view.example.origin = { kind: "actual", label: "Trusted observation", observationId: trusted.id };
    invalid(AnalysisStateSchema.safeParse(state), "must match a trusted observation");
    invalid(createAnalysisStateSchema([trusted, trusted]).safeParse(state), "must match a trusted observation");
    const schema = createAnalysisStateSchema([trusted]);
    expect(schema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);

    view.example.after.rows[0][1] = 99;
    invalid(schema.safeParse(state), "must match a trusted observation");
    view.example.after.rows[0][1] = 2;
    state.revision = state.plan.revision = state.sql.revision = state.validation.revision = 2;
    state.visualExplanation.solution.revision = 2;
    state.validation.solution = { solutionId: state.sql.id, revision: 2 };
    invalid(schema.safeParse(state), "must match a trusted observation");
  });
});
