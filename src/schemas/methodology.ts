import { z } from "zod";
import { sourceReference } from "./shared";

// IDs from the active Stage 4 index. Each occurrence in a state has a separate local ID.
export const decisionItemId = z.enum([
  "D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08",
  "D09", "D10", "D11", "D12", "D13", "D14", "D15", "D16",
  "D17", "D18", "D19", "D20", "D21", "D22", "D23", "D24",
  "D25",
]);

export const patternId = z.enum([
  "F1-P01", "F1-P02", "F1-P03", "F1-P04", "F1-P05", "F1-P06",
  "F2-P01", "F2-P02", "F2-P03", "F2-P04", "F2-P05",
  "F3-P01", "F3-P02", "F3-P03", "F3-P04", "F3-P05", "F3-P06", "F3-P07",
  "F4-P01", "F4-P02", "F4-P03", "F4-P04", "F4-P05", "F4-P06", "F4-P07",
  "F5-P01", "F5-P02", "F5-P03", "F5-P04", "F5-P05",
  "F6-P01", "F6-P02", "F6-P03", "F6-P04", "F6-P05",
]);

export const supplementaryPatternIds: ReadonlySet<z.infer<typeof patternId>> = new Set([
  "F1-P01", "F2-P05", "F3-P03", "F5-P01",
]);

// Stage 3 coordination, alternative rules and original family rules.
export const ruleId = z.enum([
  "H01", "H02", "H03", "H04", "H05", "H06", "H07", "H08",
  "H09", "H10", "H11",
  "A01", "A02", "A03", "A04", "A05", "A06", "A07", "A08",
  "A09", "A10", "A11", "A12", "A13", "A14", "A15", "A16",
  "A17", "A18", "A19", "A20", "A21", "A22", "A23", "A24",
  "A25", "A26",
  "F1-R01", "F1-R02", "F1-R03", "F1-R04", "F1-R05", "F1-R06",
  "F2-R01", "F2-R02", "F2-R03", "F2-R04", "F2-R05", "F2-R06", "F2-R07", "F2-R08",
  "F2-R09", "F2-R10", "F2-R11", "F2-R12", "F2-R13", "F2-R14", "F2-R15", "F2-R16",
  "F2-R17",
  "F3-R01", "F3-R02", "F3-R03", "F3-R04", "F3-R05", "F3-R06", "F3-R07", "F3-R08",
  "F3-R09", "F3-R10", "F3-R11", "F3-R12", "F3-R13", "F3-R14", "F3-R15", "F3-R16",
  "F3-R17", "F3-R18", "F3-R19", "F3-R20", "F3-R21", "F3-R22", "F3-R23", "F3-R24",
  "F3-R25", "F3-R26", "F3-R27", "F3-R28",
  "F4-R01", "F4-R02", "F4-R03", "F4-R04", "F4-R05", "F4-R06", "F4-R07", "F4-R08",
  "F4-R09", "F4-R10", "F4-R11", "F4-R12", "F4-R13", "F4-R14", "F4-R15", "F4-R16",
  "F4-R17", "F4-R18", "F4-R19", "F4-R20", "F4-R21", "F4-R22",
  "F5-R01", "F5-R02", "F5-R03", "F5-R04", "F5-R05", "F5-R06", "F5-R07", "F5-R08",
  "F5-R09", "F5-R10", "F5-R11", "F5-R12", "F5-R13", "F5-R14", "F5-R15", "F5-R16",
  "F6-R01", "F6-R02", "F6-R03", "F6-R04", "F6-R05", "F6-R06", "F6-R07", "F6-R08",
  "F6-R09", "F6-R10", "F6-R11", "F6-R12", "F6-R13", "F6-R14", "F6-R15", "F6-R16",
  "F6-R17", "F6-R18",
  "F1-E01", "F1-E02", "F1-E03", "F1-E04", "F1-E05", "F1-E06",
  "F2-D10",
]);
export const ruleReference = z.strictObject({ id: ruleId, source: sourceReference });
