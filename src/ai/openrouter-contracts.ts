import { z } from "zod";

export const testRequestSchema = z.strictObject({
  modelId: z.string().min(1).max(160).regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]*(?::[a-zA-Z0-9-]+)?$/),
  message: z.string().trim().min(1).max(4000),
  mode: z.enum(["text", "structured"]),
});

export const testOutputSchema = z.strictObject({ answer: z.string().trim().min(1) });

export type FreeModel = { id: string; name: string; structuredOutput: boolean; contextLength?: number; reasoning?: boolean };
export type GenerationMetrics = {
  generationCalls: number;
  modelId: string;
  responseModelId?: string;
  durationMs: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  reasoningTokens?: number;
  reportedCost?: number;
};
