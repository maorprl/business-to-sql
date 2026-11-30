import type { DataSchema } from "../schemas";
import { z } from "zod";
import { AnalysisSectionIdSchema } from "../schemas/problem-analysis";

const strings = z.array(z.string());
const string = z.string();

// Only explicit, required fields and simple arrays go to provider JSON Schema.
const value = { section: AnalysisSectionIdSchema, id: string, valueJson: string };
const analysis = z.strictObject({
  clarification: string,
  notApplicable: z.array(z.strictObject({ section: AnalysisSectionIdSchema, reason: string })),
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
    alternatives: z.array(z.strictObject({
      id: string, selected: z.boolean(), components: strings.min(1), status: z.enum(["applicable", "not-applicable", "undetermined"]),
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
  clauses: z.array(z.strictObject({ id: string, excerpt: string, operationIds: strings.min(1), decisionIds: strings, explanation: string })),
});

export const wireSchemas = { analysis, recognition, solution };

export function analysisWireFor(tableIds: string[], relationshipIds: string[]) {
  const schemaKnown = tableIds.length ? z.array(analysis.shape.schemaKnown.element.extend({
    tableId: z.enum(tableIds), relationshipId: z.enum(["", ...relationshipIds]),
  })) : analysis.shape.schemaKnown.max(0);
  return analysis.extend({ schemaKnown });
}

export function ruleAliases(ruleIds: string[]) {
  return new Map(ruleIds.map((id) => [id.replace(/^F(\d+)-/, "$1"), id]));
}

type SolutionReferences = {
  ruleIds: string[];
  findingIds: string[];
  inputFindingIds: string[];
  sourceIds: string[];
  calculationIds: string[];
  patternMatchIds: string[];
};

export function solutionWireFor(refs: SolutionReferences) {
  function referenceList(ids: string[]) {
    return ids.length ? z.array(z.enum(ids)) : z.array(z.string()).max(0);
  }
  const rules = referenceList(refs.ruleIds);
  const decision = solution.shape.decisions.element;
  const operation = solution.shape.operations.element;
  return solution.extend({
    decisions: z.array(decision.extend({
      rules,
      findingIds: referenceList(refs.findingIds),
      patternMatchIds: referenceList(refs.patternMatchIds),
      alternatives: z.array(decision.shape.alternatives.element.extend({ rules })),
    })),
    operations: z.array(operation.extend({
      findingIds: referenceList(refs.findingIds),
      inputFindingIds: referenceList(refs.inputFindingIds),
      sourceIds: referenceList(refs.sourceIds),
      calculationIds: referenceList(refs.calculationIds),
    })),
  });
}

export class AnalysisWireError extends Error {
  constructor(readonly section: string, readonly issue: string) { super(issue); }
}

export function unpackAnalysis({ clarification, known, schemaKnown, derived, assumptions, missing, notApplicable }: z.infer<typeof analysis>, dataSchema?: DataSchema) {
  const sections = Object.create(null) as Record<string, { id: string; assessment: unknown }[]>;
  function add(section: string, id: string, assessment: unknown) {
    (sections[section] ??= []).push({ id, assessment });
  }
  const declaredCardinality = z.strictObject({ status: z.literal("declared"), relationshipId: z.string() });
  function valueOf(item: { section: string; valueJson: string }, tableId?: string) {
    let parsed: unknown;
    try { parsed = JSON.parse(item.valueJson); }
    catch { throw new AnalysisWireError(item.section, "invalid_value_json"); }
    if (!parsed || typeof parsed !== "object") return parsed;
    if (item.section === "2.1" && tableId) {
      if ("tableId" in parsed && parsed.tableId !== tableId) throw new AnalysisWireError(item.section, "conflicting_source_table");
      return { ...parsed, tableId };
    }
    if (item.section !== "2.3" || !("cardinality" in parsed)) return parsed;
    const declared = declaredCardinality.safeParse(parsed.cardinality);
    if (!declared.success) return parsed;
    const definition = dataSchema?.relationships.find(({ id }) => id === declared.data.relationshipId);
    if (!definition || definition.cardinality.status !== "known") throw new AnalysisWireError(item.section, "unknown_declared_cardinality");
    return { ...parsed, cardinality: { status: "known", value: definition.cardinality.value,
      evidence: [{ kind: "schema", tableId: definition.fromTable, relationshipId: definition.id }] } };
  }
  for (const item of known) add(item.section, item.id, { status: "known", value: valueOf(item),
    evidence: [{ kind: "user", messageId: "question-message" }] });
  for (const item of schemaKnown) add(item.section, item.id, { status: "known", value: valueOf(item, item.tableId),
    evidence: [{ kind: "schema", tableId: item.tableId, ...(item.relationshipId ? { relationshipId: item.relationshipId } : {}) }] });
  for (const item of derived) add(item.section, item.id, { status: "derived", value: valueOf(item),
    basis: item.basis, basedOn: item.basedOn, reason: item.reason });
  for (const item of assumptions) add(item.section, item.id, { status: "assumption", value: valueOf(item), reason: item.reason });
  for (const item of missing) add(item.section, item.id, { status: "missing", reason: item.reason });
  for (const { section, reason } of notApplicable) {
    if (sections[section]) throw new AnalysisWireError(section, "conflicting_disposition");
    add(section, `na-${section}`, { status: "not-applicable", reason });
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

export function unpackSolution({ blockingIssue, decisions, operations, sqlKind, query, why, assumptions, clauses }: z.infer<typeof solution>, aliases: ReadonlyMap<string, string>) {
  function expand(rules: string[]) {
    return rules.map((ref) => {
      const id = aliases.get(ref);
      if (!id) throw new Error("Unknown solution rule reference");
      return id;
    });
  }
  return {
    blockingIssue: blockingIssue || null,
    decisions: decisions.map(({ rules, alternatives, ...decision }) => {
      const selected = alternatives.filter((alternative) => alternative.selected);
      if (selected.length > 1) throw new Error("Multiple selected alternatives");
      return {
        ...decision,
        ...(selected[0] ? { selectedAlternativeId: selected[0].id } : {}),
        rules: expand(rules),
        alternatives: alternatives.map((alternative) => ({
          id: alternative.id, components: alternative.components, status: alternative.status,
          reason: alternative.reason, rules: expand(alternative.rules),
        })),
      };
    }),
    operations,
    sql: sqlKind === "none" && !query && !why && !assumptions.length && !clauses.length
      ? null : { kind: sqlKind, query, why, assumptions, clauses },
  };
}
