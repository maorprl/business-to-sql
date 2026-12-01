import { z } from "zod";
import { DataSchemaSchema, DecisionSchema, PatternMatchSchema, ProblemAnalysisSchema, SolutionPlanSchema, SQLSolutionSchema } from "../schemas";
import { DecisionAlternativeSchema } from "../schemas/solution";
import { ruleId } from "../schemas/methodology";
import { text } from "../schemas/shared";

export const workflowRequestSchema = z.strictObject({
  modelId: z.union([z.literal("auto"), z.literal("google/gemini-3.8-flash"), z.string().max(160).regex(/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+:free$/)]),
  question: z.string().trim().min(1).max(4000),
  dataSchema: DataSchemaSchema.refine((schema) => schema.origin === "supplied").optional(),
});

export const analysisDraftSchema = z.strictObject({
  analysis: ProblemAnalysisSchema,
  clarification: text.nullable(),
});

export const recognitionDraftSchema = z.strictObject({
  matches: z.array(PatternMatchSchema),
  blockingIssue: text.nullable(),
});

const alternative = DecisionAlternativeSchema.extend({ rules: z.array(ruleId) });
const decision = z.strictObject({
  ...DecisionSchema.options[0].shape,
  status: z.enum(["selected", "open-preference", "undetermined", "coverage-gap", "blocked"]),
  selectedAlternativeId: DecisionSchema.options[0].shape.selectedAlternativeId.optional(),
  rules: z.array(ruleId),
  alternatives: z.array(alternative),
});
const sqlFields = SQLSolutionSchema.options[0].shape;
const clause = sqlFields.clauses.element.omit({ start: true, end: true });
export const solutionDraftSchema = z.strictObject({
  decisions: z.array(decision),
  operations: SolutionPlanSchema.shape.operations.or(z.tuple([])),
  sql: z.strictObject({
    kind: z.enum(["conditional-example", "schema-adapted"]),
    query: sqlFields.query,
    why: sqlFields.why,
    clauses: z.array(clause).min(1),
    assumptions: z.array(text),
  }).nullable(),
  blockingIssue: text.nullable(),
});
export type SolutionDraft = z.infer<typeof solutionDraftSchema>;
