import { z } from "zod";
import { decisionItemIds, patternIds, ruleIds, supplementaryIds } from "../knowledge/methodology-ids.generated.mts";
import { sourceReference } from "./shared";

export const decisionItemId = z.enum(decisionItemIds);
export const patternId = z.enum(patternIds);
export const supplementaryPatternIds: ReadonlySet<z.infer<typeof patternId>> = new Set(supplementaryIds);
export const ruleId = z.enum(ruleIds);
export const ruleReference = z.strictObject({ id: ruleId, source: sourceReference });
