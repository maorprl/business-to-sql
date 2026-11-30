import { z } from "zod";
import { BusinessQuestionSchema, DataSchemaSchema } from "./inputs";
import { ProblemAnalysisSchema } from "./problem-analysis";
import { assessmentBasis, checkGraph, checkRefs, id, provenance, revision, uniqueEntityIds, type ReportIssue } from "./shared";
import { DecisionSchema, PatternMatchSchema, SolutionPlanSchema, SQLSolutionSchema, ValidationResultSchema } from "./solution";
import { checkVisualGraph } from "./visual-graph";
import { createVisualExplanationSchema, type TrustedVisualObservation } from "./visual-explanation";

const stateShape = {
  schemaVersion: z.literal("0.1"),
  id,
  revision,
  knowledge: z.strictObject({ commit: z.string().regex(/^[0-9a-f]{40}$/), analysisVersion: z.literal("1.4") }),
  question: BusinessQuestionSchema,
  dataSchema: DataSchemaSchema.optional(),
  analysis: ProblemAnalysisSchema,
  patternMatches: z.array(PatternMatchSchema),
  decisions: z.array(DecisionSchema),
  plan: SolutionPlanSchema.optional(),
  sql: SQLSolutionSchema.optional(),
  validation: ValidationResultSchema.optional(),
};

function stateShapeFor(observations: readonly TrustedVisualObservation[]) {
  const visuals = createVisualExplanationSchema(observations);
  return z.discriminatedUnion("status", [
    z.strictObject({ ...stateShape, status: z.literal("partial"), visualExplanation: visuals.optional() }),
    z.strictObject({
      ...stateShape,
      status: z.literal("complete"),
      plan: SolutionPlanSchema,
      sql: SQLSolutionSchema,
      visualExplanation: visuals,
      validation: ValidationResultSchema,
    }),
  ]);
}
type State = z.infer<ReturnType<typeof stateShapeFor>>;

function checkAnalysis(state: State, report: ReportIssue) {
  const { question, analysis, dataSchema } = state;
  const messageIds = new Set([question.messageId, ...question.clarifications.map(({ id }) => id)]);
  const tableIds = new Set(dataSchema?.tables.map(({ id }) => id));
  const schemaRelationships = new Map(dataSchema?.relationships.map((relation) => [relation.id, relation]));
  const sourceTables = new Map(analysis.sections["2.1"]?.flatMap(({ id, assessment }) =>
    "value" in assessment ? [[id, assessment.value.tableId] as const] : [],
  ));
  const cardinalityByFinding = new Map(analysis.sections["2.3"]?.flatMap(({ id, assessment }) =>
    "value" in assessment ? [[id, assessment.value.cardinality] as const] : [],
  ));
  const findings = Object.values(analysis.sections).flatMap((items) =>
    (items ?? []).map(({ id, assessment }) => ({
      id, status: assessment.status, basis: assessmentBasis(assessment, cardinalityByFinding.get(id)),
    })),
  );

  function evidence(refs: z.infer<typeof provenance>[], path: (number | string)[]) {
    refs.forEach((ref, index) => {
      if (ref.kind === "user") checkRefs([ref.messageId], messageIds, report, [...path, index, "messageId"]);
      if (ref.kind === "schema") {
        checkRefs([ref.tableId], tableIds, report, [...path, index, "tableId"]);
        if (ref.relationshipId) {
          const relation = schemaRelationships.get(ref.relationshipId);
          if (!relation || (relation.fromTable !== ref.tableId && relation.toTable !== ref.tableId)) {
            report([...path, index, "relationshipId"], "Schema relationship must exist and belong to the cited table");
          }
        }
        if (dataSchema?.origin === "hypothetical") report([...path, index], "Hypothetical schema cannot serve as known evidence");
      }
    });
  }

  for (const [sectionId, items] of Object.entries(analysis.sections)) {
    items?.forEach(({ assessment }, index) => {
      if (assessment.status === "known") evidence(assessment.evidence, ["analysis", "sections", sectionId, index, "assessment", "evidence"]);
    });
  }
  analysis.sections["2.1"]?.forEach(({ assessment }, index) => {
    if ("value" in assessment && assessment.value.tableId) {
      const path = ["analysis", "sections", "2.1", index, "assessment", "value", "tableId"];
      checkRefs([assessment.value.tableId], tableIds, report, path);
      if (dataSchema?.origin === "hypothetical" && assessmentBasis(assessment) === "known") {
        report(path, "A source linked to a hypothetical table cannot be known");
      }
    }
  });
  analysis.sections["2.3"]?.forEach(({ assessment }, index) => {
    if (!("value" in assessment) || assessment.value.cardinality.status !== "known") return;
    const { fromSourceId, toSourceId, cardinality } = assessment.value;
    const path = ["analysis", "sections", "2.3", index, "assessment", "value", "cardinality", "evidence"];
    evidence(cardinality.evidence, path);
    if (cardinality.evidence.every((ref) => ref.kind === "methodology")) {
      report(path, "Known cardinality requires evidence about these sources");
    }
    cardinality.evidence.forEach((ref, evidenceIndex) => {
      if (ref.kind !== "schema") return;
      const relation = ref.relationshipId ? schemaRelationships.get(ref.relationshipId) : undefined;
      if (relation?.fromTable !== sourceTables.get(fromSourceId) || relation?.toTable !== sourceTables.get(toSourceId) ||
        relation?.cardinality.status !== "known" || relation.cardinality.value !== cardinality.value) {
        report([...path, evidenceIndex], "Schema evidence must identify the declared relationship and cardinality");
      }
    });
  });
  return {
    findingIds: new Set(findings.map(({ id }) => id)),
    assumptionIds: new Set(findings.filter(({ basis }) => basis === "assumption").map(({ id }) => id)),
    valueIds: new Set(findings.filter(({ basis }) => basis !== undefined).map(({ id }) => id)),
    knownIds: new Set(findings.filter(({ basis }) => basis === "known").map(({ id }) => id)),
    missingIds: new Set(findings.filter(({ status }) => status === "missing").map(({ id }) => id)),
    sourceIds: new Set(analysis.sections["2.1"]?.filter(({ assessment }) => "value" in assessment).map(({ id }) => id)),
    calculationIds: new Set(analysis.sections["4.1"]?.filter(({ assessment }) => "value" in assessment).map(({ id }) => id)),
  };
}

function checkVisuals(state: State, report: ReportIssue, refs: ReturnType<typeof checkAnalysis>) {
  const { visualExplanation, sql, plan, dataSchema, analysis } = state;
  if (!visualExplanation) return;
  if (visualExplanation.solution.solutionId !== sql?.id || visualExplanation.solution.revision !== sql.revision) {
    report(["visualExplanation", "solution"], "Visuals must reference the current SQL solution and revision");
  }
  const operations = new Map(plan?.operations.map((operation) => [operation.id, operation]));
  const clauses = new Map(sql?.clauses.map((clause) => [clause.id, clause]));
  const sourceTables = new Map(analysis.sections["2.1"]?.map(({ id, assessment }) => [
    id, "value" in assessment ? assessment.value.tableId : undefined,
  ]));
  const relationshipFindings = new Map(analysis.sections["2.3"]?.map(({ id, assessment }) => [id, assessment]));
  const schemaRelationships = new Map(dataSchema?.relationships.map((relation) => [relation.id, relation]));

  visualExplanation.views.forEach((view, index) => {
    const path = ["visualExplanation", "views", index];
    checkRefs(view.operationIds, new Set(operations.keys()), report, [...path, "operationIds"]);
    checkRefs(view.sourceIds, refs.sourceIds, report, [...path, "sourceIds"]);
    checkRefs(view.clauseIds, new Set(clauses.keys()), report, [...path, "clauseIds"]);
    const viewOperations = new Set(view.operationIds);
    const relatedDecisionIds = new Set(view.operationIds.flatMap((id) => operations.get(id)?.decisionIds ?? []));
    checkRefs(view.decisionIds, relatedDecisionIds, report, [...path, "decisionIds"]);
    view.clauseIds.forEach((id, clauseIndex) => {
      const clause = clauses.get(id);
      if (clause && !clause.operationIds.some((operationId) => viewOperations.has(operationId))) {
        report([...path, "clauseIds", clauseIndex], "SQL clause must explain one of the view operations");
      }
    });

    if (view.kind === "solution-flow" || view.kind === "dependency-graph") {
      checkVisualGraph(view, operations, analysis, report, path);
    }

    if (view.kind === "sql-annotations") {
      view.annotations.forEach((note, noteIndex) => {
        const clause = clauses.get(note.clauseId);
        if (!clause?.operationIds.includes(note.operationId) || note.decisionIds.some((id) => !clause.decisionIds.includes(id))) {
          report([...path, "annotations", noteIndex], "Annotation must match its SQL clause references");
        }
      });
    }

    const relationships = view.kind === "erd" ? view.relationships : view.kind === "fan-out" ? [view.relationship] : [];
    relationships.forEach((relation, relationIndex) => {
      const location = view.kind === "erd" ? [...path, "relationships", relationIndex] : [...path, "relationship"];
      let knownCardinality: string | undefined;
      if (relation.basis.kind === "schema") {
        const source = schemaRelationships.get(relation.basis.relationshipId);
        if (!source || source.fromTable !== sourceTables.get(relation.fromSourceId) || source.toTable !== sourceTables.get(relation.toSourceId)) {
          report([...location, "basis"], "Relationship does not match the supplied schema endpoints");
        } else if (source.cardinality.status === "known") {
          knownCardinality = source.cardinality.value;
        }
      } else if (relation.basis.kind === "finding") {
        const finding = relationshipFindings.get(relation.basis.findingId);
        if (!finding || !("value" in finding) || finding.value.fromSourceId !== relation.fromSourceId || finding.value.toSourceId !== relation.toSourceId) {
          report([...location, "basis"], "Relationship does not match the analysis finding endpoints");
        } else if (assessmentBasis(finding) === "known" && assessmentBasis(finding.value.cardinality) === "known" && "value" in finding.value.cardinality) {
          knownCardinality = finding.value.cardinality.value;
        }
      }
      const knownSources = refs.knownIds.has(relation.fromSourceId) && refs.knownIds.has(relation.toSourceId);
      if (relation.cardinality.status === "known" && (!knownSources || relation.cardinality.value !== knownCardinality)) {
        report([...location, "cardinality"], "Known cardinality must match known source evidence");
      }
    });
  });
}

function checkPlanDecisions(state: State, report: ReportIssue) {
  const { plan, decisions } = state;
  if (!plan) return;
  const byId = new Map(decisions.map((decision) => [decision.id, decision]));
  const open = new Set(decisions.filter(({ status }) => status !== "selected").map(({ id }) => id));
  checkRefs(plan.unresolvedDecisionIds, open, report, ["plan", "unresolvedDecisionIds"]);
  const recorded = new Set(plan.unresolvedDecisionIds);
  for (const id of open) {
    if (!recorded.has(id)) report(["plan", "unresolvedDecisionIds"], `Unrecorded open decision: ${id}`);
    if (plan.status === "complete" && byId.get(id)?.status !== "open-preference") {
      report(["plan", "unresolvedDecisionIds"], `Complete plan has a material unresolved decision: ${id}`);
    }
  }
  if (plan.status !== "complete") return;
  plan.operations.forEach((operation, index) => {
    const pending = [...operation.decisionIds];
    const visited = new Set<string>();
    while (pending.length) {
      const id = pending.pop();
      if (id === undefined) break;
      if (visited.has(id)) continue;
      visited.add(id);
      const decision = byId.get(id);
      if (!decision) continue; // The reference and decision graph are checked separately.
      if (decision.selectedAlternativeId === undefined) {
        report(["plan", "operations", index, "decisionIds"], `Operation depends on a decision without an applicable selection: ${id}`);
      }
      pending.push(...decision.dependencies);
    }
  });
}

export function createAnalysisStateSchema(observations: readonly TrustedVisualObservation[] = []) {
  return stateShapeFor(observations).superRefine((state, ctx) => validateState(state,
    (path, message) => ctx.addIssue({ code: "custom", path, message }),
  ));
}

function validateState(state: State, report: ReportIssue) {
  const { plan, sql, validation } = state;
  const refs = checkAnalysis(state, report);
  const matchIds = uniqueEntityIds(state.patternMatches, report, ["patternMatches"]);
  const decisionIds = new Set(state.decisions.map(({ id }) => id));
  checkGraph(state.decisions, report, ["decisions"]);
  const matchById = new Map(state.patternMatches.map((match) => [match.id, match]));
  state.patternMatches.forEach((match, index) => {
    checkRefs(match.findingIds, refs.findingIds, report, ["patternMatches", index, "findingIds"]);
  });
  state.decisions.forEach((decision, index) => {
    checkRefs(decision.findingIds, refs.findingIds, report, ["decisions", index, "findingIds"]);
    checkRefs(decision.patternMatchIds, matchIds, report, ["decisions", index, "patternMatchIds"]);
    for (const matchId of decision.patternMatchIds) {
      if (matchById.has(matchId) && !matchById.get(matchId)?.decisionItemIds.includes(decision.decisionItemId)) {
        report(["decisions", index, "patternMatchIds"], "Pattern match must link to this methodology decision item");
      }
    }
  });

  const operations = new Map(plan?.operations.map((operation) => [operation.id, operation]));
  const operationIds = new Set(operations.keys());
  if (plan) {
    checkPlanDecisions(state, report);
    const inputs = sql?.kind === "schema-adapted" ? refs.knownIds : refs.valueIds;
    plan.operations.forEach((operation, index) => {
      const path = ["plan", "operations", index];
      checkRefs(operation.findingIds, refs.findingIds, report, [...path, "findingIds"]);
      checkRefs(operation.decisionIds, decisionIds, report, [...path, "decisionIds"]);
      checkRefs(operation.sourceIds, refs.sourceIds, report, [...path, "sourceIds"]);
      checkRefs(operation.calculationIds, refs.calculationIds, report, [...path, "calculationIds"]);
      checkRefs(operation.inputFindingIds, inputs, report, [...path, "inputFindingIds"]);
      if (sql?.kind === "schema-adapted") {
        checkRefs(operation.sourceIds, refs.knownIds, report, [...path, "sourceIds"]);
        checkRefs(operation.calculationIds, refs.knownIds, report, [...path, "calculationIds"]);
      }
    });
  }

  if (sql) {
    if (sql.planId !== plan?.id) report(["sql", "planId"], "SQL must reference the current plan");
    if (sql.kind === "schema-adapted" && (state.dataSchema?.id !== sql.schemaId || state.dataSchema.origin !== "supplied")) {
      report(["sql", "schemaId"], "Schema-adapted SQL requires the currently supplied schema");
    }
    sql.clauses.forEach((clause, index) => {
      checkRefs(clause.operationIds, operationIds, report, ["sql", "clauses", index, "operationIds"]);
      const relatedDecisions = new Set(clause.operationIds.flatMap((id) => operations.get(id)?.decisionIds ?? []));
      checkRefs(clause.decisionIds, relatedDecisions, report, ["sql", "clauses", index, "decisionIds"]);
    });
  }

  for (const [name, artifact] of [["plan", plan], ["sql", sql], ["validation", validation]] as const) {
    if (artifact && artifact.revision !== state.revision) report([name, "revision"], "Artifact must match the current state revision");
  }
  if (validation) {
    if (validation.solution?.solutionId !== sql?.id) {
      report(["validation", "solution"], "Validation must reference the current SQL when SQL exists");
    }
    checkRefs(validation.assumptionFindingIds, refs.assumptionIds, report, ["validation", "assumptionFindingIds"]);
    checkRefs(validation.missingFindingIds, refs.missingIds, report, ["validation", "missingFindingIds"]);
    validation.checks.forEach((check, index) => {
      checkRefs(check.findingIds, refs.findingIds, report, ["validation", "checks", index, "findingIds"]);
      checkRefs(check.operationIds, operationIds, report, ["validation", "checks", index, "operationIds"]);
    });
  }
  checkVisuals(state, report, refs);

  if (state.status === "complete") {
    if (state.analysis.coverage !== "reviewed") report(["analysis", "coverage"], "Complete state requires reviewed analysis");
    if (state.plan.status !== "complete") report(["plan", "status"], "Complete state requires a complete plan");
  }
}

export const AnalysisStateSchema = createAnalysisStateSchema();
export type AnalysisState = z.infer<typeof AnalysisStateSchema>;
