import type { z } from "zod";
import type { AnalysisState } from "../schemas";
import type { GenerationMetrics } from "../ai/openrouter-contracts";
import type { workflowRequestSchema } from "./drafts";

export type WorkflowRequest = z.infer<typeof workflowRequestSchema>;

export const workflowPhases = [
  "analysis", "recognition", "decisions", "sql-components", "sql", "validation", "explanation",
] as const;
export type WorkflowPhase = typeof workflowPhases[number];
export type ModelStage = "analysis" | "recognition" | "solution";

export type StageMeasurement = {
  stage: ModelStage;
  contextBytes: number;
  knowledgeBytes: number;
  knowledgeEntries: number;
  outputBudget: number;
  metrics: GenerationMetrics;
};
export type WorkflowResult = {
  state: AnalysisState;
  knowledgeVersion: string;
  stoppingReason?: string;
  measurements: StageMeasurement[];
};
export type WorkflowEvent =
  | { type: "progress"; phase: WorkflowPhase }
  | { type: "measurement"; measurement: StageMeasurement }
  | { type: "checkpoint"; result: WorkflowResult; resumeToken?: string }
  | { type: "result"; result: WorkflowResult }
  | { type: "error"; phase: WorkflowPhase; code: string; message: string; details?: string[] };
