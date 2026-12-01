import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createFreeModelRouter } from "../ai/free-model-router";
import type { generateFreeStructured } from "../ai/openrouter";
import { OpenRouterError } from "../ai/openrouter-errors";
import type { GenerationMetrics } from "../ai/openrouter-contracts";
import { getKnowledgeEntry, resolveKnowledgeReference, retrieveKnowledge } from "../knowledge/retrieval.mts";
import type { KnowledgeIndex } from "../knowledge/indexer.mts";
import { AnalysisStateSchema, DecisionSchema, SolutionPlanSchema,
  type AnalysisState, type ProblemAnalysis, type SQLSolution, type ValidationResult, type VisualExplanation,
} from "../schemas";
import { assessmentBasis, type Assessment } from "../schemas/shared";
import { retrieveSolutionKnowledge } from "./solution-knowledge";
import { buildPrompt } from "./prompts";
import { analysisDraftSchema, recognitionDraftSchema, solutionDraftSchema, type SolutionDraft } from "./drafts";
import { AnalysisWireError, analysisWireFor, ruleAliases, solutionWireFor, unpackAnalysis, unpackRecognition, unpackSolution, wireSchemas } from "./wire";
import type { ModelStage, StageMeasurement, WorkflowEvent, WorkflowPhase, WorkflowRequest, WorkflowResult } from "./contracts";

const budgets = { analysis: 5400, recognition: 2600, solution: 7600 } satisfies Record<ModelStage, number>;
export class WorkflowError extends Error {
  constructor(readonly phase: WorkflowPhase, readonly code: string, message: string, readonly details?: string[]) {
    super(message);
  }
}

function validationDetail(issue: z.core.$ZodIssue) {
  const path = issue.path.join(".") || "שורש התוצר";
  const message = issue.message === "Reviewed analysis accounts for this section"
    ? "סעיף חובה חסר. בניתוח סופי יש לסווג כל סעיף כממצא, כחסר או כלא רלוונטי."
    : issue.message;
  return `${path}: ${message.slice(0, 240)}`;
}

function parse<T>(schema: z.ZodType<T>, data: unknown, phase: WorkflowPhase) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new WorkflowError(phase, "invalid_output", "התוצר לא עבר אימות מבנה או עקיבות.",
    result.error.issues.slice(0, 17).map(validationDetail));
}

function findings(analysis: ProblemAnalysis) {
  const nested = new Map(analysis.sections["2.3"]?.flatMap(({ id, assessment }) =>
    "value" in assessment ? [[id, assessment.value.cardinality] as const] : [],
  ));
  return Object.values(analysis.sections).flatMap((items) => (items ?? []).map(({ id, assessment }) => ({
    id, status: assessment.status, basis: assessmentBasis(assessment, nested.get(id)),
  })));
}

function validateAnalysisReferences(index: KnowledgeIndex, analysis: ProblemAnalysis) {
  const spans = [...index.entries.values()].flatMap((entry) => [entry.source, ...entry.context]);
  const allowed = new Set(spans.map(({ path, anchor }) => `${path}#${anchor}`));
  function check(assessment: Assessment) {
    if (assessment.status !== "known") return;
    for (const evidence of assessment.evidence) {
      if (evidence.kind === "methodology" && !allowed.has(`${evidence.source.path}#${evidence.source.anchor}`)) {
        throw new WorkflowError("analysis", "invalid_reference", "ממצא הניתוח מפנה למקור מתודולוגי שאינו באינדקס.");
      }
    }
  }
  for (const entries of Object.values(analysis.sections)) entries?.forEach(({ assessment }) => check(assessment));
  analysis.sections["2.3"]?.forEach(({ assessment }) => {
    if ("value" in assessment) check(assessment.value.cardinality);
  });
}

function materializeDecisions(draft: SolutionDraft, index: KnowledgeIndex, retrievedIds: ReadonlySet<string>) {
  function ruleReference(id: string) {
    if (!retrievedIds.has(id)) throw new WorkflowError("decisions", "invalid_reference", "החלטה מפנה לכלל שלא אוחזר.");
    const { source } = getKnowledgeEntry(index, id);
    const reference = { id, source: { path: source.path, anchor: source.anchor } };
    resolveKnowledgeReference(index, reference);
    return reference;
  }
  return parse(z.array(DecisionSchema), draft.decisions.map((decision) => ({
    ...decision,
    rules: decision.rules.map(ruleReference),
    alternatives: decision.alternatives.map((alternative) => ({ ...alternative, rules: alternative.rules.map(ruleReference) })),
  })), "decisions");
}

function materializeSql(draft: NonNullable<SolutionDraft["sql"]>, schemaId: string | undefined): SQLSolution {
  const { query, why, kind, assumptions } = draft;
  const clauses = draft.clauses.map((clause) => {
    const start = query.indexOf(clause.excerpt);
    if (start < 0 || start !== query.lastIndexOf(clause.excerpt)) {
      throw new WorkflowError("sql", "invalid_output", "קטע בהסבר חייב להופיע בדיוק פעם אחת בשאילתה.");
    }
    return { ...clause, start, end: start + clause.excerpt.length };
  });
  const shared = { id: "sql-1", planId: "plan-1", revision: 1, dialect: "bigquery" as const, query, why, clauses };
  if (kind === "schema-adapted") {
    if (!schemaId || assumptions.length) {
      throw new WorkflowError("sql", "invalid_output", "פתרון שמותאם לסכימה דורש סכימה שסופקה וללא הנחות מימוש.");
    }
    return { ...shared, kind, schemaId };
  }
  return { ...shared, kind, assumptions };
}

function solutionFlow(plan: AnalysisState["plan"] & object, sql: SQLSolution): VisualExplanation {
  return {
    solution: { revision: sql.revision, solutionId: sql.id },
    views: [{
      id: "solution-flow", kind: "solution-flow", coverage: { kind: "complete" },
      title: "זרימת הפתרון", purpose: "תלויות לוגיות בין פעולות השאילתה",
      operationIds: plan.operations.map(({ id }) => id),
      decisionIds: [...new Set(plan.operations.flatMap(({ decisionIds }) => decisionIds))],
      sourceIds: [...new Set(plan.operations.flatMap(({ sourceIds }) => sourceIds))],
      clauseIds: sql.clauses.map(({ id }) => id),
      nodes: plan.operations.map(({ id, purpose, dependencies }) => ({
        id, operationId: id, label: purpose, dependencies,
      })),
    }],
  };
}

function validationOf(analysis: ProblemAnalysis, sql: SQLSolution): ValidationResult {
  const list = findings(analysis);
  return {
    revision: 1,
    solution: { revision: 1, solutionId: sql.id },
    assumptionFindingIds: list.filter(({ basis }) => basis === "assumption").map(({ id }) => id),
    missingFindingIds: list.filter(({ status }) => status === "missing").map(({ id }) => id),
    openIssues: [],
    checks: [
      { id: "structural", stage: "visual-explanation", method: "structural", status: "passed",
        description: "מבנה, הפניות ותלויות בפתרון ובהמחשה", evidence: "AnalysisStateSchema ואימות מקורות הידע",
        findingIds: [], operationIds: [] },
      { id: "logical-review", stage: "sql", method: "logical-review", status: "not-run",
        description: "בדיקת נכונות אנליטית עצמאית", findingIds: [], operationIds: [] },
      { id: "offline-execution", stage: "sql", method: "offline-execution", status: "not-run",
        description: "בדיקת הרצה", findingIds: [], operationIds: [] },
    ],
  };
}

export type WorkflowCheckpoint = { next: "recognition" | "solution"; result: WorkflowResult };

type ModelRequest = Parameters<typeof generateFreeStructured>[0];
type Generate = (request: ModelRequest, schema: z.ZodType<unknown>) => Promise<{ value: unknown; metrics: GenerationMetrics }>;

export async function runWorkflow(
  input: WorkflowRequest,
  { index, generate = createFreeModelRouter(), signal, emit = () => undefined, resume, save = () => undefined }:
  { index: KnowledgeIndex; generate?: Generate; signal?: AbortSignal; emit?: (event: WorkflowEvent) => void; resume?: WorkflowCheckpoint; save?: (checkpoint: WorkflowCheckpoint) => string | void },
): Promise<WorkflowResult> {
  if (!index.commit) throw new WorkflowError("analysis", "knowledge_unavailable", "לא ניתן לאמת את גרסת מקורות הידע.");
  const measurements: StageMeasurement[] = [...(resume?.result.measurements ?? [])];
  function progress(phase: WorkflowPhase) { emit({ type: "progress", phase }); }
  async function call(
    stage: ModelStage, phase: WorkflowPhase, knowledge: ReturnType<typeof retrieveKnowledge>, payload: unknown,
    schema: z.ZodType<unknown> = wireSchemas[stage],
  ) {
    progress(phase);
    const { prompt, knowledgeBytes } = buildPrompt(stage, knowledge, payload);
    const providerSchemaBytes = Buffer.byteLength(JSON.stringify(z.toJSONSchema(schema)), "utf8");
    const contextBytes = Buffer.byteLength(prompt, "utf8") + providerSchemaBytes;
    const outputBudget = budgets[stage];
    const attempts: GenerationMetrics[] = [];
    const started = performance.now();
    try {
      const result = await generate({
        modelId: input.modelId, message: prompt, signal,
        budget: { maxOutputTokens: outputBudget, contextBytes, reasoningTokens: stage === "solution" ? 1024 : 0 },
        onMetrics: (value) => { attempts.push(value); },
      }, schema);
      if (!attempts.length) attempts.push(result.metrics);
      return result.value;
    } catch (error) {
      if (error instanceof WorkflowError) throw error;
      if (error instanceof OpenRouterError) throw new WorkflowError(phase, error.code, error.message, error.diagnostics);
      throw new WorkflowError(phase, "model_error", "לא ניתן להשלים את הקריאה למודל בשלב זה.");
    } finally {
      if (!attempts.length) attempts.push({ modelId: input.modelId, generationCalls: 0, durationMs: Math.round(performance.now() - started) });
      for (const metrics of attempts) {
        const measurement = { stage, knowledgeBytes, contextBytes, outputBudget, knowledgeEntries: knowledge.entries.length, metrics };
        measurements.push(measurement);
        emit({ type: "measurement", measurement });
      }
    }
  }
  function finish(state: AnalysisState, stoppingReason?: string): WorkflowResult {
    return { state, stoppingReason, measurements: [...measurements], knowledgeVersion: index.version };
  }

  const question = { id: "question-1", messageId: "question-message", text: input.question, clarifications: [] };
  const questionContext = { question, dataSchema: input.dataSchema ?? null };
  async function analyse() {
    const analysisSchema = analysisWireFor(input.dataSchema?.tables.map(({ id }) => id) ?? [],
      input.dataSchema?.relationships.map(({ id }) => id) ?? []);
    const analysisKnowledge = retrieveKnowledge(index, { stage: "analysis" });
    async function draft(context: typeof questionContext & { coverageCorrection?: string[] }) {
      const wireAnalysis = parse(analysisSchema, await call("analysis", "analysis",
        analysisKnowledge, context, analysisSchema), "analysis");
      try {
        return unpackAnalysis(wireAnalysis, input.dataSchema);
      } catch (error) {
        throw new WorkflowError("analysis", "invalid_output", "ערך או הפניה בממצאי הניתוח אינם תקינים.",
          error instanceof AnalysisWireError ? [`${error.section}: ${error.issue}`] : undefined);
      }
    }
    let analysisDraft = await draft(questionContext);
    const firstCheck = analysisDraftSchema.safeParse(analysisDraft);
    const coverageCorrection = firstCheck.success ? [] : firstCheck.error.issues.filter(issue => issue.message === "Reviewed analysis accounts for this section" && issue.path.length === 3).map(issue => String(issue.path[2]));
    if (coverageCorrection.length) {
      analysisDraft = await draft({ ...questionContext, coverageCorrection });
    }
    const analysed = parse(analysisDraftSchema, analysisDraft, "analysis");
    validateAnalysisReferences(index, analysed.analysis);
    const early = parse(AnalysisStateSchema, {
      schemaVersion: "0.1", status: "partial", id: randomUUID(), revision: 1,
      knowledge: { commit: index.commit, analysisVersion: "1.4" }, dataSchema: input.dataSchema,
      question, analysis: analysed.analysis, patternMatches: [], decisions: [],
    }, "analysis");
    if (analysed.clarification) return { state: early, reason: analysed.clarification };
    if (analysed.analysis.coverage !== "reviewed") {
      throw new WorkflowError("analysis", "invalid_output", "ניתוח שממשיך לפתרון חייב לכסות את כל סעיפי הניתוח.");
    }
    return { state: early, reason: null };
  }
  function checkpoint(next: WorkflowCheckpoint["next"], state: AnalysisState) {
    const result = finish(state);
    const resumeToken = save({ next, result }) || undefined;
    emit({ type: "checkpoint", result, resumeToken });
  }
  const analysis = resume ? { state: parse(AnalysisStateSchema, resume.result.state, "analysis"), reason: null } : await analyse();
  const early = analysis.state;
  if (analysis.reason) return finish(early, analysis.reason);
  const analysisContext = { ...questionContext, analysis: early.analysis };
  if (!resume) checkpoint("recognition", early);
  async function recognize() {
    const wireRecognition = parse(wireSchemas.recognition, await call("recognition", "recognition",
      retrieveKnowledge(index, { stage: "recognition" }), analysisContext), "recognition");
    const recognised = parse(recognitionDraftSchema, unpackRecognition(wireRecognition), "recognition");
    const recognizedState = parse(AnalysisStateSchema, { ...early, patternMatches: recognised.matches }, "recognition");
    return { state: recognizedState, reason: recognised.blockingIssue };
  }
  const recognition = resume?.next === "solution" ? { state: early, reason: null } : await recognize();
  const recognizedState = recognition.state;
  if (recognition.reason) return finish(recognizedState, recognition.reason);
  const matches = recognizedState.patternMatches;
  const patterns = matches.flatMap((match) => match.status === "recognized" && match.patternId ? [match.patternId] : []);
  if (!patterns.length) throw new WorkflowError("recognition", "invalid_output", "לא זוהתה תבנית והמודל לא ציין חסם.");
  if (resume?.next !== "solution") checkpoint("solution", recognizedState);
  const sectionIds = Object.entries(early.analysis.sections)
    .filter(([, items]) => items?.some(({ assessment }) => assessment.status !== "not-applicable"))
    .map(([section]) => section);
  const decisionItems = matches.flatMap((match) => match.status === "not-matched" ? [] : match.decisionItemIds);
  const allowedMatches = Object.fromEntries([...new Set(decisionItems)].map((id) => [
    id, matches.filter((match) => match.status !== "not-matched" && match.decisionItemIds.includes(id)).map((match) => match.id),
  ]));
  const retrieved = retrieveSolutionKnowledge(index, patterns, decisionItems, sectionIds);
  const aliases = ruleAliases(retrieved.entries.filter(({ kind }) => kind.endsWith("-rule")).map(({ id }) => id));
  const entries = findings(early.analysis);
  const solutionSchema = solutionWireFor({
    ruleIds: [...aliases.keys()],
    findingIds: entries.map(({ id }) => id),
    inputFindingIds: entries.filter(({ basis }) => basis !== undefined).map(({ id }) => id),
    sourceIds: early.analysis.sections["2.1"]?.filter(({ assessment }) => "value" in assessment).map(({ id }) => id) ?? [],
    calculationIds: early.analysis.sections["4.1"]?.filter(({ assessment }) => "value" in assessment).map(({ id }) => id) ?? [],
    patternMatchIds: matches.map(({ id }) => id),
  });
  const wireSolution = parse(solutionSchema, await call("solution", "decisions", retrieved, {
    ...analysisContext, patternMatches: matches, allowedMatches, ruleAliases: Object.fromEntries(aliases),
  }, solutionSchema), "decisions");
  let unpackedSolution;
  try {
    unpackedSolution = unpackSolution(wireSolution, aliases);
  } catch {
    throw new WorkflowError("decisions", "invalid_output", "בחירת החלופות או ההפניות לכללים אינה תקינה.");
  }
  const draft = parse(solutionDraftSchema, unpackedSolution, "decisions");
  const decisions = materializeDecisions(draft, index, new Set(retrieved.entries.map(({ id }) => id)));
  progress("sql-components");
  const plan = draft.operations.length ? parse(SolutionPlanSchema, {
    id: "plan-1", revision: 1, status: draft.blockingIssue ? "partial" : "complete", operations: draft.operations,
    unresolvedDecisionIds: decisions.filter(({ status }) => status !== "selected").map(({ id }) => id),
  }, "sql-components") : undefined;
  if (draft.blockingIssue) {
    if (draft.sql) throw new WorkflowError("decisions", "invalid_output", "התקבל SQL יחד עם חסם לפתרון.");
    return finish(parse(AnalysisStateSchema, { ...recognizedState, plan, decisions }, "decisions"), draft.blockingIssue);
  }
  progress("sql");
  if (!draft.sql || !plan || !decisions.length || plan.operations.some(({ decisionIds, components }) => !decisionIds.length || !components.length)) {
    throw new WorkflowError("sql", "invalid_output", "לא התקבלו שאילתה, תוכנית או רכיבי SQL והחלטות לכל פעולה.");
  }
  const sql = materializeSql(draft.sql, input.dataSchema?.id);
  const coveredOps = new Set(sql.clauses.flatMap(({ operationIds }) => operationIds));
  if (plan.operations.some(({ id }) => !coveredOps.has(id))) {
    throw new WorkflowError("sql", "invalid_output", "חסר קטע SQL מוסבר שמקושר לאחת הפעולות בתוכנית.");
  }
  progress("validation");
  const state = parse(AnalysisStateSchema, {
    ...recognizedState, status: "complete", decisions, plan, sql,
    validation: validationOf(early.analysis, sql), visualExplanation: solutionFlow(plan, sql),
  }, "validation");
  progress("explanation");
  return finish(state);
}
