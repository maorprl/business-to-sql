import { z } from "zod";
import { BusinessQuestionSchema, DataSchemaSchema } from "./inputs";
import { ProblemAnalysisSchema } from "./problem-analysis";
import { checkGraph, checkRefs, id, provenance, revision, uniqueEntityIds, type ReportIssue } from "./shared";
import { DecisionSchema, PatternMatchSchema, SolutionPlanSchema, SQLSolutionSchema, ValidationResultSchema } from "./solution";
import { VisualExplanationSchema } from "./visual-explanation";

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
  visualExplanation: VisualExplanationSchema.optional(),
  validation: ValidationResultSchema.optional(),
};

const analysisState = z.discriminatedUnion("status", [
  z.strictObject({ ...stateShape, status: z.literal("partial") }),
  z.strictObject({
    ...stateShape,
    status: z.literal("complete"),
    plan: SolutionPlanSchema,
    sql: SQLSolutionSchema,
    visualExplanation: VisualExplanationSchema,
    validation: ValidationResultSchema,
  }),
]);

function checkAnalysis(state: z.infer<typeof analysisState>, report: ReportIssue) {
  const { question, analysis, dataSchema } = state;
  const messageIds = new Set([question.messageId, ...question.clarifications.map(({ id }) => id)]);
  const tableIds = new Set(dataSchema?.tables.map(({ id }) => id));
  const findings = Object.values(analysis.sections).flatMap((items) => (items ?? []).map(({ id, assessment }) => ({ id, status: assessment.status })));

  function evidence(refs: z.infer<typeof provenance>[], path: (number | string)[]) {
    refs.forEach((ref, index) => {
      if (ref.kind === "user") checkRefs([ref.messageId], messageIds, report, [...path, index, "messageId"]);
      if (ref.kind === "schema") {
        checkRefs([ref.tableId], tableIds, report, [...path, index, "tableId"]);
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
      checkRefs([assessment.value.tableId], tableIds, report, ["analysis", "sections", "2.1", index, "assessment", "value", "tableId"]);
    }
  });
  analysis.sections["2.3"]?.forEach(({ assessment }, index) => {
    if ("value" in assessment && assessment.value.cardinality.status === "known") {
      evidence(assessment.value.cardinality.evidence, ["analysis", "sections", "2.3", index, "assessment", "value", "cardinality", "evidence"]);
    }
  });
  return {
    findingIds: new Set(findings.map(({ id }) => id)),
    assumptionIds: new Set(findings.filter(({ status }) => status === "assumption").map(({ id }) => id)),
    missingIds: new Set(findings.filter(({ status }) => status === "missing").map(({ id }) => id)),
    sourceIds: new Set(analysis.sections["2.1"]?.filter(({ assessment }) => "value" in assessment).map(({ id }) => id)),
    calculationIds: new Set(analysis.sections["4.1"]?.filter(({ assessment }) => "value" in assessment).map(({ id }) => id)),
  };
}

function checkVisuals(state: z.infer<typeof analysisState>, report: ReportIssue, refs: ReturnType<typeof checkAnalysis>) {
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
      const nodes = new Map(view.nodes.map((node) => [node.id, node]));
      view.nodes.forEach((node, nodeIndex) => {
        const operation = operations.get(node.operationId);
        if ("calculationId" in node && typeof node.calculationId === "string" && !operation?.calculationIds.includes(node.calculationId)) {
          report([...path, "nodes", nodeIndex, "calculationId"], "Calculation does not belong to this operation");
        }
        for (const input of node.dependencies) {
          const dependency = nodes.get(input);
          if (dependency && dependency.operationId !== node.operationId && !operation?.dependencies.includes(dependency.operationId)) {
            report([...path, "nodes", nodeIndex, "dependencies"], "Graph edge does not match a plan dependency");
          }
        }
      });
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
        } else if (finding.status !== "assumption" && finding.value.cardinality.status === "known") {
          knownCardinality = finding.value.cardinality.value;
        }
      }
      if (relation.cardinality.status === "known" && relation.cardinality.value !== knownCardinality) {
        report([...location, "cardinality"], "Known cardinality must match known source evidence");
      }
    });
  });
}

export const AnalysisStateSchema = analysisState.superRefine((state, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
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
    checkRefs(plan.unresolvedDecisionIds, decisionIds, report, ["plan", "unresolvedDecisionIds"]);
    const unresolvedIds = new Set(state.decisions.filter(({ status, selectedAlternativeId }) =>
      status !== "selected" && selectedAlternativeId === undefined).map(({ id }) => id));
    checkRefs(plan.unresolvedDecisionIds, unresolvedIds, report, ["plan", "unresolvedDecisionIds"]);
    plan.operations.forEach((operation, index) => {
      const path = ["plan", "operations", index];
      checkRefs(operation.findingIds, refs.findingIds, report, [...path, "findingIds"]);
      checkRefs(operation.decisionIds, decisionIds, report, [...path, "decisionIds"]);
      checkRefs(operation.sourceIds, refs.sourceIds, report, [...path, "sourceIds"]);
      checkRefs(operation.calculationIds, refs.calculationIds, report, [...path, "calculationIds"]);
      if (plan.status === "complete" && operation.decisionIds.some((id) => unresolvedIds.has(id))) {
        report([...path, "decisionIds"], "Complete operations must resolve their referenced decisions");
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
});

export type AnalysisState = z.infer<typeof AnalysisStateSchema>;
