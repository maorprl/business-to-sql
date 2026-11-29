import { z } from "zod";
import { decisionItemId, patternId, ruleReference, supplementaryPatternIds } from "./methodology";
import { binding, checkGraph, id, ids, revision, text, uniqueEntityIds } from "./shared";

const evidenceIds = ids.refine((items) => items.length > 0, "Link at least one finding");
const recognition = {
  id,
  findingIds: evidenceIds,
  decisionItemIds: z.array(decisionItemId).min(1),
  reason: text,
};
export const PatternMatchSchema = z.discriminatedUnion("status", [
  z.strictObject({ ...recognition, status: z.literal(["recognized", "not-matched", "undetermined"]), patternId }),
  z.strictObject({ ...recognition, status: z.literal("coverage-gap"), patternId: z.never().optional() }),
]).superRefine((match, ctx) => {
  if (new Set(match.decisionItemIds).size !== match.decisionItemIds.length) {
    ctx.addIssue({ code: "custom", path: ["decisionItemIds"], message: "Duplicate decision item ID" });
  }
});

export const DecisionAlternativeSchema = z.strictObject({
  id,
  components: z.array(text).min(1),
  status: z.enum(["applicable", "not-applicable", "undetermined"]),
  reason: text,
  rules: z.array(ruleReference),
});

const decision = {
  id,
  decisionItemId,
  rationale: text,
  findingIds: evidenceIds,
  patternMatchIds: ids,
  rules: z.array(ruleReference),
  dependencies: ids,
  alternatives: z.array(DecisionAlternativeSchema),
};
export const DecisionSchema = z.discriminatedUnion("status", [
  z.strictObject({ ...decision, status: z.literal("selected"), selectedAlternativeId: id }),
  z.strictObject({ ...decision, status: z.literal("open-preference"), selectedAlternativeId: id.optional() }),
  z.strictObject({ ...decision, status: z.literal(["undetermined", "coverage-gap", "blocked"]), selectedAlternativeId: z.never().optional() }),
]).superRefine((decision, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  uniqueEntityIds(decision.alternatives, report, ["alternatives"]);
  const applicable = decision.alternatives.filter((alternative) => alternative.status === "applicable");
  if (decision.selectedAlternativeId && !applicable.some(({ id }) => id === decision.selectedAlternativeId)) {
    report(["selectedAlternativeId"], "A selection must refer to an applicable alternative");
  }
  if (decision.status === "open-preference" && applicable.length < 2) {
    report(["alternatives"], "Open preference needs at least two applicable alternatives");
  }
});

const operation = z.strictObject({
  id,
  purpose: text,
  sourceIds: ids,
  dependencies: ids,
  findingIds: evidenceIds,
  decisionIds: ids,
  calculationIds: ids,
  components: z.array(text),
  output: z.strictObject({ columns: z.array(text), grain: text, population: text }).optional(),
  constraints: z.array(text),
});

export const SolutionPlanSchema = z.strictObject({
  id,
  revision,
  status: z.enum(["partial", "complete"]),
  operations: z.array(operation).min(1),
  unresolvedDecisionIds: ids,
}).superRefine((plan, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  checkGraph(plan.operations, report, ["operations"]);
  if (plan.status === "complete") {
    if (plan.unresolvedDecisionIds.length) report(["unresolvedDecisionIds"], "Complete plan has unresolved decisions");
    plan.operations.forEach((step, index) => {
      if (!step.output) report(["operations", index, "output"], "Complete plan requires an output for each operation");
    });
  }
});

const clause = z.strictObject({
  id,
  excerpt: text,
  start: z.int().nonnegative(),
  end: z.int().positive(),
  operationIds: ids.refine((items) => items.length > 0),
  decisionIds: ids,
  explanation: text,
});

const sql = {
  id,
  revision,
  planId: id,
  dialect: z.literal("bigquery"),
  query: text,
  why: text,
  clauses: z.array(clause).min(1),
};

export const SQLSolutionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...sql, kind: z.literal("conditional-example"), assumptions: z.array(text).min(1) }),
  z.strictObject({ ...sql, kind: z.literal("schema-adapted"), schemaId: id }),
]).superRefine((solution, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  uniqueEntityIds(solution.clauses, report, ["clauses"]);
  solution.clauses.forEach(({ start, end, excerpt }, index) => {
    if (start >= end || end > solution.query.length || solution.query.slice(start, end) !== excerpt) {
      report(["clauses", index, "excerpt"], "Clause offsets must identify the exact SQL excerpt");
    }
  });
});

const check = z.strictObject({
  id,
  stage: z.enum(["analysis", "recognition", "decision", "plan", "sql", "visual-explanation", "conversation"]),
  method: z.enum(["structural", "logical-review", "offline-execution"]),
  status: z.enum(["passed", "failed", "not-run"]),
  description: text,
  evidence: text.optional(),
  findingIds: ids,
  operationIds: ids,
}).refine((check) => check.status === "not-run" || check.evidence !== undefined, { path: ["evidence"], message: "Recorded results require evidence" });

export const ValidationResultSchema = z.strictObject({
  revision,
  solution: binding.optional(),
  checks: z.array(check),
  assumptionFindingIds: ids,
  missingFindingIds: ids,
  openIssues: z.array(text),
}).superRefine((result, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  uniqueEntityIds(result.checks, report, ["checks"]);
  if (result.solution && result.solution.revision !== result.revision) {
    report(["solution", "revision"], "Validation and SQL revisions must match");
  }
});

export function isSupplementaryPattern(match: z.infer<typeof PatternMatchSchema>) {
  return match.patternId !== undefined && supplementaryPatternIds.has(match.patternId);
}

export type PatternMatch = z.infer<typeof PatternMatchSchema>;
export type Decision = z.infer<typeof DecisionSchema>;
export type SolutionPlan = z.infer<typeof SolutionPlanSchema>;
export type SQLSolution = z.infer<typeof SQLSolutionSchema>;
export type ValidationResult = z.infer<typeof ValidationResultSchema>;
