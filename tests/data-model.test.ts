import { describe, expect, it } from "vitest";
import {
  AnalysisSectionIdSchema, AnalysisStateSchema, BusinessQuestionSchema, DataSchemaSchema, DecisionSchema,
  isSupplementaryPattern, PatternMatchSchema, ProblemAnalysisSchema, SolutionPlanSchema, SQLSolutionSchema,
  ValidationResultSchema, VisualDescriptorSchema, VisualExplanationSchema, type AnalysisState,
} from "../src/schemas";
import { aggregationWithoutSchema, rankingAwaitingClarification, regionalCustomerRanking } from "./fixtures/analysis-states";

const full = regionalCustomerRanking;
const [erd, fanOut, transformation, flow, dependencies, window, annotations] = full.visualExplanation.views;
const requiredSections = [
  "1.1", "1.2", "1.3", "2.1", "2.2", "2.3", "2.4", "2.5", "3.1", "3.2", "3.3", "3.4", "4.1", "4.2", "4.3", "4.4", "4.5",
] as const;

function rejects(schema: { safeParse(value: unknown): { success: boolean } }, value: unknown) {
  expect(schema.safeParse(value).success).toBe(false);
}

describe("individual contracts", () => {
  it.each([
    ["BusinessQuestion", BusinessQuestionSchema, full.question, { ...full.question, text: " " }],
    ["DataSchema", DataSchemaSchema, full.dataSchema, { ...full.dataSchema, tables: [] }],
    ["ProblemAnalysis", ProblemAnalysisSchema, full.analysis, { ...full.analysis, methodologyVersion: "1.3" }],
    ["PatternMatch", PatternMatchSchema, full.patternMatches[0], { ...full.patternMatches[0], patternId: "F4-P08" }],
    ["Decision", DecisionSchema, full.decisions[0], { ...full.decisions[0], selectedAlternativeId: "unknown" }],
    ["SolutionPlan", SolutionPlanSchema, full.plan, { ...full.plan, operations: [] }],
    ["SQLSolution", SQLSolutionSchema, full.sql, { ...full.sql, dialect: "sqlite" }],
    ["VisualExplanation", VisualExplanationSchema, full.visualExplanation, { ...full.visualExplanation, views: [] }],
    ["ValidationResult", ValidationResultSchema, full.validation, { ...full.validation, revision: 0 }],
    ["AnalysisState", AnalysisStateSchema, full, { ...full, schemaVersion: "0.2" }],
  ] as const)("%s accepts its fixture and rejects invalid or empty data", (_, schema, valid, invalid) => {
    expect(schema.safeParse(valid).success).toBe(true);
    rejects(schema, invalid);
    rejects(schema, {});
  });

  it("rejects duplicate business message IDs and missing schema endpoints or key columns", () => {
    rejects(BusinessQuestionSchema, { ...full.question, clarifications: [{ id: full.question.messageId, text: "All customers" }] });
    const badKey = structuredClone(full.dataSchema);
    badKey.tables[0].keys[0].columns = ["inferred_key"];
    rejects(DataSchemaSchema, badKey);

    const badPair = structuredClone(full.dataSchema);
    badPair.relationships[0].columnPairs[0].to = "region";
    rejects(DataSchemaSchema, badPair);
    rejects(DataSchemaSchema, { ...full.dataSchema, origin: "hypothetical" });
  });

  it("preserves the new and supplementary identifiers and supports tentative recognition", () => {
    const match = full.patternMatches[0];
    const supplementary = PatternMatchSchema.parse({ ...match, patternId: "F5-P01" });
    expect(isSupplementaryPattern(supplementary)).toBe(true);
    expect(PatternMatchSchema.safeParse({ ...match, patternId: "F3-P07", status: "undetermined" }).success).toBe(true);
    expect(PatternMatchSchema.safeParse({ ...match, patternId: undefined, status: "coverage-gap" }).success).toBe(true);
    rejects(PatternMatchSchema, { ...match, decisionItemIds: ["D26"] });
  });

  it("distinguishes alternative validity from unresolved decisions and open preferences", () => {
    const selected = full.decisions[0];
    const [alternative] = selected.alternatives;
    const open = { ...selected, status: "open-preference", selectedAlternativeId: undefined,
      alternatives: [...selected.alternatives, { ...alternative, id: "second-applicable" }] };
    expect(DecisionSchema.safeParse(open).success).toBe(true);
    rejects(DecisionSchema, { ...open, alternatives: [alternative, { ...alternative, id: "rejected", status: "not-applicable" }] });
    rejects(DecisionSchema, { ...selected, alternatives: [{ ...alternative, status: "undetermined" }] });
    rejects(DecisionSchema, { ...selected, rules: [{ ...selected.rules[0], id: "H12" }] });
    expect(DecisionSchema.safeParse(rankingAwaitingClarification.decisions[0]).success).toBe(true);
  });

  it("validates exact SQL excerpts and recorded validation evidence", () => {
    rejects(SQLSolutionSchema, { ...full.sql, clauses: [{ ...full.sql.clauses[0], start: 0 }] });
    rejects(ValidationResultSchema, { ...full.validation, checks: [{ ...full.validation.checks[0], status: "passed" }] });
  });
});

describe("Problem Analysis v1.4", () => {
  it("maps the exact 17 source IDs in a reviewed analysis", () => {
    expect(AnalysisSectionIdSchema.options).toEqual(requiredSections);
    expect(Object.keys(full.analysis.sections)).toEqual(requiredSections);
    expect(ProblemAnalysisSchema.safeParse(full.analysis).success).toBe(true);
  });

  it.each(requiredSections)("reviewed analysis accounts for section %s", (section) => {
    const analysis: AnalysisState["analysis"] = structuredClone(full.analysis);
    delete analysis.sections[section];
    rejects(ProblemAnalysisSchema, analysis);
  });

  it("distinguishes omission, missing, not-applicable, assumptions and derivation", () => {
    const { analysis } = aggregationWithoutSchema;
    expect(ProblemAnalysisSchema.safeParse(analysis).success).toBe(true);
    expect(analysis.sections["2.2"][0].assessment.status).toBe("missing");
    expect(full.analysis.sections["3.1"][0].assessment.status).toBe("not-applicable");
    expect(analysis.sections["2.1"][0].assessment.status).toBe("assumption");
    expect(analysis.sections["4.1"][0].assessment.status).toBe("derived");
    rejects(ProblemAnalysisSchema, { ...analysis, sections: { "1.4": [] } });
    rejects(ProblemAnalysisSchema, { ...analysis, sections: { "2.2": [{ id: "grain", assessment: { status: "missing", reason: "Unknown", value: "One row per order" } }] } });
  });

  it("validates structured ordering, applicability and logical condition relations", () => {
    const evidence = [{ kind: "user", messageId: "message-1" }];
    const known = (id: string, value: object) => [{ id, assessment: { status: "known", value, evidence } }];
    const predicate = { condition: "Only matching order events", purpose: "filtering", kind: "existence" };
    const sections = {
      "1.3": known("sort", { ordering: [{ expression: "total", direction: "desc" }], limit: 5 }),
      "3.1": [...known("eligibility", predicate), ...known("region", { ...predicate, condition: "Region is North", kind: "predicate" })],
      "3.2": known("eligibility-level", { conditionId: "eligibility", level: "Customer", calculationIds: [] }),
      "3.3": known("eligibility-scope", { conditionId: "eligibility", scope: "output-population", appliesTo: "Output customers" }),
      "3.4": known("eligibility-logic", { conditionIds: ["eligibility", "region"], relationship: "Both must hold" }),
    };
    expect(ProblemAnalysisSchema.safeParse({ ...aggregationWithoutSchema.analysis, sections }).success).toBe(true);
    rejects(ProblemAnalysisSchema, { ...aggregationWithoutSchema.analysis, sections: {
      ...sections, "3.3": known("bad-scope", { conditionId: "sort", scope: "output-population", appliesTo: "Output customers" }),
    } });
  });

  it("rejects invalid finding, type-specific and calculation dependencies", () => {
    const analysis = structuredClone(aggregationWithoutSchema.analysis);
    analysis.sections["4.1"][0].assessment.basedOn = ["monthly-count"];
    rejects(ProblemAnalysisSchema, analysis);

    const reviewed = structuredClone(full.analysis);
    reviewed.sections["4.4"][0].assessment.value.dependencyIds = ["rank-calc"];
    rejects(ProblemAnalysisSchema, reviewed);
    reviewed.sections["4.4"][0].assessment.value.dependencyIds = ["customers"];
    rejects(ProblemAnalysisSchema, reviewed);
  });
});

describe("visual descriptors", () => {
  const views = full.visualExplanation.views;
  it.each(views)("accepts and rejects malformed $kind descriptors", (view) => {
    expect(VisualDescriptorSchema.safeParse(view).success).toBe(true);
    rejects(VisualDescriptorSchema, { ...view, operationIds: [] });
  });

  it("distinguishes actual from synthetic samples and checks row width", () => {
    if (transformation.kind !== "transformation") throw new Error("Fixture must contain a transformation");
    const { example } = transformation;
    rejects(VisualDescriptorSchema, { ...transformation, example: { ...example, origin: { kind: "actual", label: "Recorded rows" } } });
    expect(VisualDescriptorSchema.safeParse({
      ...transformation, example: { ...example, origin: { kind: "actual", label: "Recorded rows", evidence: "External observation reference" } },
    }).success).toBe(true);
    rejects(VisualDescriptorSchema, { ...transformation, example: { ...example, after: { ...example.after, rows: [[1]] } } });
  });

  it("keeps unverified relationships unknown", () => {
    if (fanOut.kind !== "fan-out") throw new Error("Fixture must contain fan-out");
    const unknown = {
      ...fanOut.relationship,
      basis: { kind: "unverified", reason: "Missing uniqueness evidence" },
      cardinality: { status: "unknown", reason: "Both sides may repeat" },
    };
    expect(VisualDescriptorSchema.safeParse({ ...fanOut, relationship: unknown }).success).toBe(true);
    rejects(VisualDescriptorSchema, { ...fanOut, relationship: { ...unknown, cardinality: fanOut.relationship.cardinality } });
  });

  it("rejects graph cycles and edges inconsistent with the plan", () => {
    if (flow.kind !== "solution-flow") throw new Error("Fixture must contain a flow");
    const [count, rank] = flow.nodes;
    rejects(VisualDescriptorSchema, { ...flow, nodes: [{ ...count, dependencies: [rank.id] }, rank] });
    const reversed = { ...flow, nodes: [{ ...count, dependencies: [rank.id] }, { ...rank, dependencies: [] }] };
    rejects(AnalysisStateSchema, { ...full, visualExplanation: { ...full.visualExplanation, views: [reversed] } });
  });

  it("rejects incorrect schema relationship claims and clause annotations", () => {
    if (erd.kind !== "erd" || annotations.kind !== "sql-annotations") throw new Error("Fixtures must contain both views");
    const mismatched = { ...erd, relationships: [{ ...erd.relationships[0], cardinality: { status: "known", value: "1:1", evidence: "Unsubstantiated" } }] };
    rejects(AnalysisStateSchema, { ...full, visualExplanation: { ...full.visualExplanation, views: [mismatched] } });
    const wrongClause = { ...annotations, annotations: [{ ...annotations.annotations[0], operationId: "count-orders" }] };
    rejects(AnalysisStateSchema, { ...full, visualExplanation: { ...full.visualExplanation, views: [wrongClause] } });
  });

  it("rejects missing window functions and calculation references", () => {
    if (window.kind !== "window" || dependencies.kind !== "dependency-graph") throw new Error("Fixtures must contain both views");
    rejects(VisualDescriptorSchema, { ...window, functions: [] });
    const wrongCalculation = { ...dependencies, nodes: [dependencies.nodes[0], { ...dependencies.nodes[1], calculationId: "count-calc" }] };
    rejects(AnalysisStateSchema, { ...full, visualExplanation: { ...full.visualExplanation, views: [wrongCalculation] } });
  });
});

describe("AnalysisState cross-contract validation and JSON", () => {
  it.each([aggregationWithoutSchema, rankingAwaitingClarification, full])("round-trips $question.id", (state) => {
    const saved = JSON.stringify(AnalysisStateSchema.parse(state));
    expect(AnalysisStateSchema.parse(JSON.parse(saved))).toEqual(state);
  });

  it("requires a visual for a complete solution and rejects stale solution IDs or revisions", () => {
    rejects(AnalysisStateSchema, { ...full, visualExplanation: undefined });
    rejects(AnalysisStateSchema, { ...full, visualExplanation: { ...full.visualExplanation, solution: { revision: 2, solutionId: full.sql.id } } });
    rejects(AnalysisStateSchema, { ...full, visualExplanation: { ...full.visualExplanation, solution: { revision: 1, solutionId: "other-sql" } } });
    rejects(AnalysisStateSchema, { ...full, revision: 2 });
  });

  it("works without source schema before SQL and permits explicitly conditional SQL", () => {
    expect(AnalysisStateSchema.safeParse(aggregationWithoutSchema).success).toBe(true);
    rejects(AnalysisStateSchema, { ...full, dataSchema: undefined });
    const { schemaId, ...sql } = full.sql;
    expect(schemaId).toBe(full.dataSchema.id);
    expect(SQLSolutionSchema.safeParse({ ...sql, kind: "conditional-example", assumptions: ["Table names are illustrative"] }).success).toBe(true);
    rejects(SQLSolutionSchema, { ...sql, kind: "conditional-example", assumptions: [] });
  });

  it("accepts a complete conditional state without a supplied schema", () => {
    const state: Extract<AnalysisState, { status: "complete" }> = structuredClone(full);
    delete state.dataSchema;
    state.analysis.sections["2.1"] = state.analysis.sections["2.1"]?.map(({ id, assessment }) => {
      if (!("value" in assessment)) return { id, assessment };
      const { name, role, requiredData } = assessment.value;
      return { id, assessment: { status: "assumption", value: { name, role, requiredData }, reason: "An illustrative source" } };
    });
    state.analysis.sections["2.3"] = [{
      id: "customers-orders",
      assessment: { status: "assumption", reason: "The physical data model is unknown", value: {
        fromSourceId: "customers", toSourceId: "orders", matchCondition: "Matching customer IDs",
        cardinality: { status: "missing", reason: "Key constraints were not supplied" },
      } },
    }];
    const { schemaId, ...sql } = full.sql;
    expect(schemaId).toBe("retail-schema");
    state.sql = { ...sql, kind: "conditional-example", assumptions: ["Assume unique customer IDs and one row per order."] };
    state.visualExplanation.views = [transformation, flow, dependencies, window, annotations];
    expect(AnalysisStateSchema.parse(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it("rejects dangling or circular operation and decision references", () => {
    const [count, rank] = full.plan.operations;
    rejects(SolutionPlanSchema, { ...full.plan, operations: [rank] });
    rejects(SolutionPlanSchema, { ...full.plan, operations: [{ ...count, dependencies: [rank.id] }, rank] });
    const [countDecision, rankDecision] = full.decisions;
    rejects(AnalysisStateSchema, { ...full, decisions: [{ ...countDecision, dependencies: [rankDecision.id] }, rankDecision] });
    rejects(AnalysisStateSchema, { ...full, decisions: [{ ...countDecision, patternMatchIds: ["missing-match"] }, rankDecision] });
    rejects(AnalysisStateSchema, { ...full, decisions: [{ ...countDecision, findingIds: ["unknown-finding"] }, rankDecision] });
  });

  it("rejects unknown schema evidence and wrong validation finding statuses", () => {
    const analysis = structuredClone(aggregationWithoutSchema.analysis);
    analysis.sections["1.2"][0] = { ...analysis.sections["1.2"][0], assessment: {
      ...analysis.sections["1.2"][0].assessment, evidence: [{ kind: "user", messageId: "unknown-message" }],
    } };
    rejects(AnalysisStateSchema, { ...aggregationWithoutSchema, analysis });
    rejects(AnalysisStateSchema, { ...full, validation: { ...full.validation, assumptionFindingIds: ["rank-calc"] } });
  });
});
