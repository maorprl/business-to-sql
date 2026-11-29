import { z } from "zod";
import { binding, checkGraph, checkRefs, id, ids, ordering, relationshipCardinality, text, uniqueEntityIds } from "./shared";

const snapshot = z.strictObject({
  grain: text,
  columns: z.array(text).min(1),
  rows: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))),
}).superRefine(({ columns, rows }, ctx) => {
  if (new Set(columns).size !== columns.length) {
    ctx.addIssue({ code: "custom", path: ["columns"], message: "Column names must be unique within a snapshot" });
  }
  rows.forEach((row, index) => {
    if (row.length !== columns.length) {
      ctx.addIssue({ code: "custom", path: ["rows", index], message: "Row width must match columns" });
    }
  });
});

const sampleOrigin = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("synthetic"), label: text }),
  z.strictObject({ kind: z.literal("actual"), label: text, evidence: text }),
]);
const sampleTransform = z.strictObject({ origin: sampleOrigin, before: z.array(snapshot).min(1), after: snapshot });

const visualRelationship = z.strictObject({
  fromSourceId: id,
  toSourceId: id,
  basis: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("schema"), relationshipId: id }),
    z.strictObject({ kind: z.literal("finding"), findingId: id }),
    z.strictObject({ kind: z.literal("unverified"), reason: text }),
  ]),
  matchCondition: text.optional(),
  cardinality: relationshipCardinality,
}).refine((relation) => relation.basis.kind !== "unverified" || relation.cardinality.status === "unknown", {
  path: ["cardinality"], message: "Unverified relationship cardinality must remain unknown",
});

const descriptor = {
  id,
  title: text,
  purpose: text,
  operationIds: ids.refine((items) => items.length > 0),
  decisionIds: ids,
  sourceIds: ids,
  clauseIds: ids,
};
const graphNode = z.strictObject({ id, label: text, operationId: id, dependencies: ids });
const dependencyNode = graphNode.extend({ kind: z.enum(["operation", "calculation", "cte"]), calculationId: id.optional() })
  .refine((node) => (node.kind === "calculation") === (node.calculationId !== undefined), {
    path: ["calculationId"], message: "Calculation nodes must reference a calculation",
  });

export const VisualDescriptorSchema = z.discriminatedUnion("kind", [
  z.strictObject({ ...descriptor, kind: z.literal("erd"), relationships: z.array(visualRelationship).min(1) }),
  z.strictObject({ ...descriptor, kind: z.literal("fan-out"), relationship: visualRelationship, effectOnMultiplicity: text, example: sampleTransform.optional() }),
  z.strictObject({ ...descriptor, kind: z.literal("transformation"), example: sampleTransform }),
  z.strictObject({ ...descriptor, kind: z.literal("solution-flow"), nodes: z.array(graphNode).min(1) }),
  z.strictObject({ ...descriptor, kind: z.literal("dependency-graph"), nodes: z.array(dependencyNode).min(1) }),
  z.strictObject({
    ...descriptor,
    kind: z.literal("window"),
    functions: z.array(z.strictObject({
      expression: text,
      partitionBy: z.array(text),
      orderBy: z.array(ordering),
      frame: text.optional(),
      tiePolicy: text.optional(),
    })).min(1),
    example: sampleTransform.optional(),
  }),
  z.strictObject({
    ...descriptor,
    kind: z.literal("sql-annotations"),
    annotations: z.array(z.strictObject({ clauseId: id, operationId: id, decisionIds: ids, explanation: text })).min(1),
  }),
]).superRefine((view, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  if (view.kind === "solution-flow" || view.kind === "dependency-graph") {
    checkGraph(view.nodes, report, ["nodes"]);
    checkRefs(view.nodes.map((node) => node.operationId), new Set(view.operationIds), report, ["nodes"]);
  }
  if (view.kind === "sql-annotations") {
    view.annotations.forEach((note, index) => {
      checkRefs([note.operationId], new Set(view.operationIds), report, ["annotations", index, "operationId"]);
      checkRefs([note.clauseId], new Set(view.clauseIds), report, ["annotations", index, "clauseId"]);
      checkRefs(note.decisionIds, new Set(view.decisionIds), report, ["annotations", index, "decisionIds"]);
    });
  }
  const relationships = view.kind === "erd" ? view.relationships : view.kind === "fan-out" ? [view.relationship] : [];
  relationships.forEach((relation, index) => {
    checkRefs([relation.fromSourceId, relation.toSourceId], new Set(view.sourceIds), report,
      view.kind === "erd" ? ["relationships", index] : ["relationship"]);
  });
});

export const VisualExplanationSchema = z.strictObject({
  solution: binding,
  views: z.array(VisualDescriptorSchema).min(1),
}).superRefine(({ views }, ctx) => {
  uniqueEntityIds(views, (path, message) => ctx.addIssue({ code: "custom", path, message }), ["views"]);
});

export type VisualExplanation = z.infer<typeof VisualExplanationSchema>;
