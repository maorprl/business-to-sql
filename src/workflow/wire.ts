import { z } from "zod";
import { AnalysisSectionIdSchema } from "../schemas/problem-analysis";

const strings = z.array(z.string());
const string = z.string();

// Only explicit, required fields and simple arrays go to provider JSON Schema.
const value = { section: AnalysisSectionIdSchema, id: string, valueJson: string };
const disposition = z.strictObject({ status: z.enum(["findings", "not-applicable", "unreviewed"]), reason: string });
const coverage = z.strictObject(Object.fromEntries(AnalysisSectionIdSchema.options.map((section) => [section, disposition] as const)));
const analysis = z.strictObject({
  clarification: string,
  coverage,
  known: z.array(z.strictObject(value)),
  schemaKnown: z.array(z.strictObject({ ...value, tableId: string, relationshipId: string })),
  derived: z.array(z.strictObject({ ...value, basedOn: strings, basis: z.enum(["known", "assumption"]), reason: string })),
  assumptions: z.array(z.strictObject({ ...value, reason: string })),
  missing: z.array(z.strictObject({ section: AnalysisSectionIdSchema, id: string, reason: string })),
});

const recognition = z.strictObject({
  blockingIssue: string,
  matches: z.array(z.strictObject({
    id: string, patternId: string,
    status: z.enum(["recognized", "not-matched", "undetermined", "coverage-gap"]),
    decisionItemIds: strings, findingIds: strings, reason: string,
  })),
});

const solution = z.strictObject({
  blockingIssue: string,
  decisions: z.array(z.strictObject({
    id: string, decisionItemId: string, rationale: string,
    findingIds: strings, patternMatchIds: strings, rules: strings, dependencies: strings,
    status: z.enum(["selected", "open-preference", "undetermined", "coverage-gap", "blocked"]),
    selectedAlternativeId: string,
    alternatives: z.array(z.strictObject({
      id: string, components: strings, status: z.enum(["applicable", "not-applicable", "undetermined"]),
      reason: string, rules: strings,
    })),
  })),
  operations: z.array(z.strictObject({
    id: string, purpose: string, sourceIds: strings, dependencies: strings,
    findingIds: strings, inputFindingIds: strings, decisionIds: strings, calculationIds: strings,
    components: strings, constraints: strings,
    output: z.strictObject({ columns: strings, grain: string, population: string }),
  })),
  sqlKind: z.enum(["none", "conditional-example", "schema-adapted"]),
  query: string,
  why: string,
  assumptions: strings,
  clauses: z.array(z.strictObject({ id: string, excerpt: string, operationIds: strings, decisionIds: strings, explanation: string })),
});

export const wireSchemas = { analysis, recognition, solution };

export function analysisWireFor(tableIds: string[], relationshipIds: string[]) {
  const schemaKnown = tableIds.length ? z.array(analysis.shape.schemaKnown.element.extend({
    tableId: z.enum(tableIds), relationshipId: z.enum(["", ...relationshipIds]),
  })) : analysis.shape.schemaKnown.max(0);
  return analysis.extend({ schemaKnown });
}

export function solutionWireFor(ruleIds: string[]) {
  const rules = ruleIds.length ? z.array(z.enum(ruleIds)) : z.array(z.string()).max(0);
  const decision = solution.shape.decisions.element;
  return solution.extend({
    decisions: z.array(decision.extend({
      rules,
      alternatives: z.array(decision.shape.alternatives.element.extend({ rules })),
    })),
  });
}

export function unpackAnalysis({ clarification, known, schemaKnown, derived, assumptions, missing, coverage }: z.infer<typeof analysis>) {
  const sections = Object.create(null) as Record<string, { id: string; assessment: unknown }[]>;
  function add(section: string, id: string, assessment: unknown) {
    if (coverage[section]?.status !== "findings") throw new Error("Section disposition contradicts its findings");
    (sections[section] ??= []).push({ id, assessment });
  }
  // Value shapes are checked separately for each section by ProblemAnalysisSchema.
  for (const item of known) add(item.section, item.id, { status: "known", value: JSON.parse(item.valueJson),
    evidence: [{ kind: "user", messageId: "question-message" }] });
  for (const item of schemaKnown) add(item.section, item.id, { status: "known", value: JSON.parse(item.valueJson),
    evidence: [{ kind: "schema", tableId: item.tableId, ...(item.relationshipId ? { relationshipId: item.relationshipId } : {}) }] });
  for (const item of derived) add(item.section, item.id, { status: "derived", value: JSON.parse(item.valueJson),
    basis: item.basis, basedOn: item.basedOn, reason: item.reason });
  for (const item of assumptions) add(item.section, item.id, { status: "assumption", value: JSON.parse(item.valueJson), reason: item.reason });
  for (const item of missing) add(item.section, item.id, { status: "missing", reason: item.reason });
  for (const [section, { status, reason }] of Object.entries(coverage)) {
    if (status === "not-applicable") sections[section] = [{ id: `na-${section}`, assessment: { status, reason } }];
    if (status === "findings" && !sections[section]?.length) throw new Error("Section marked as findings is empty");
    if (status === "unreviewed" && !clarification) throw new Error("A ready analysis cannot leave a section unreviewed");
  }
  return {
    clarification: clarification || null,
    analysis: { methodologyVersion: "1.4", coverage: clarification ? "partial" : "reviewed", sections },
  };
}

export function unpackRecognition({ matches, blockingIssue }: z.infer<typeof recognition>) {
  return { blockingIssue: blockingIssue || null, matches: matches.map(({ patternId, ...match }) =>
    patternId ? { ...match, patternId } : match) };
}

export function unpackSolution({ blockingIssue, decisions, operations, sqlKind, query, why, assumptions, clauses }: z.infer<typeof solution>) {
  return {
    blockingIssue: blockingIssue || null,
    decisions: decisions.map(({ selectedAlternativeId, ...decision }) =>
      selectedAlternativeId ? { ...decision, selectedAlternativeId } : decision),
    operations,
    sql: sqlKind === "none" && !query && !why && !assumptions.length && !clauses.length
      ? null : { kind: sqlKind, query, why, assumptions, clauses },
  };
}
