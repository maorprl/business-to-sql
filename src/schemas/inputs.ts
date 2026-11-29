import { z } from "zod";
import { checkRefs, id, ids, relationshipCardinality, text, uniqueEntityIds } from "./shared";

export const BusinessQuestionSchema = z.strictObject({
  id,
  text,
  messageId: id,
  clarifications: z.array(z.strictObject({ id, text })),
}).superRefine((question, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const clarificationIds = uniqueEntityIds(question.clarifications, report, ["clarifications"]);
  if (clarificationIds.has(question.messageId)) report(["messageId"], "Initial message duplicates a clarification");
});

const column = z.strictObject({
  id,
  name: text,
  type: text.optional(),
  nullable: z.boolean().optional(),
});

const table = z.strictObject({
  id,
  name: text,
  columns: z.array(column),
  keys: z.array(z.strictObject({
    kind: z.enum(["primary", "unique"]),
    columns: ids.refine((refs) => refs.length > 0),
    evidence: text,
  })),
});

const relationship = z.strictObject({
  id,
  fromTable: id,
  toTable: id,
  columnPairs: z.array(z.strictObject({ from: id, to: id })),
  condition: text.optional(),
  cardinality: relationshipCardinality,
}).refine((relation) => relation.columnPairs.length > 0 || relation.condition !== undefined, {
  path: ["columnPairs"], message: "A declared relationship needs column pairs or a condition",
});

export const DataSchemaSchema = z.strictObject({
  id,
  origin: z.enum(["supplied", "hypothetical"]),
  evidence: text,
  tables: z.array(table).min(1),
  relationships: z.array(relationship),
}).superRefine((schema, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const tables = uniqueEntityIds(schema.tables, report, ["tables"]);
  uniqueEntityIds(schema.relationships, report, ["relationships"]);
  const columnsByTable = new Map(schema.tables.map((table, index) => {
    const columnIds = uniqueEntityIds(table.columns, report, ["tables", index, "columns"]);
    table.keys.forEach((key, keyIndex) => checkRefs(key.columns, columnIds, report, ["tables", index, "keys", keyIndex, "columns"]));
    return [table.id, columnIds] as const;
  }));
  const noColumns = new Set<string>();
  schema.relationships.forEach((relation, index) => {
    const path = ["relationships", index];
    checkRefs([relation.fromTable], tables, report, [...path, "fromTable"]);
    checkRefs([relation.toTable], tables, report, [...path, "toTable"]);
    relation.columnPairs.forEach((pair, pairIndex) => {
      checkRefs([pair.from], columnsByTable.get(relation.fromTable) ?? noColumns, report, [...path, "columnPairs", pairIndex, "from"]);
      checkRefs([pair.to], columnsByTable.get(relation.toTable) ?? noColumns, report, [...path, "columnPairs", pairIndex, "to"]);
    });
    if (schema.origin === "hypothetical" && relation.cardinality.status === "known") {
      report([...path, "cardinality"], "Hypothetical schema cannot establish known cardinality");
    }
  });
});

export type BusinessQuestion = z.infer<typeof BusinessQuestionSchema>;
export type DataSchema = z.infer<typeof DataSchemaSchema>;
