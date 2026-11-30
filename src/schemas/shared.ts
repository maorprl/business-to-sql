import { z } from "zod";

export const text = z.string().refine((value) => value.trim().length > 0, "Text is required");
export const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]*$/);
export const ids = z.array(id).refine((values) => new Set(values).size === values.length, "Duplicate IDs");
export const revision = z.int().positive();
export const binding = z.strictObject({ revision, solutionId: id });

export const sourceReference = z.strictObject({
  path: z.string().regex(/^docs\/[A-Za-z0-9_./-]+\.md$/).refine((path) => !path.split("/").includes("..")),
  anchor: text,
});

export const provenance = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("user"), messageId: id }),
  z.strictObject({ kind: z.literal("schema"), tableId: id, relationshipId: id.optional() }),
  z.strictObject({ kind: z.literal("methodology"), source: sourceReference }),
]);

export function assessment<T extends z.ZodType>(value: T) {
  return z.discriminatedUnion("status", [
    z.strictObject({ status: z.literal("known"), value, evidence: z.array(provenance).min(1) }),
    z.strictObject({
      status: z.literal("derived"), value, basedOn: ids.refine((items) => items.length > 0),
      basis: z.enum(["known", "assumption"]), reason: text,
    }),
    z.strictObject({ status: z.literal("assumption"), value, reason: text }),
    z.strictObject({ status: z.literal(["missing", "not-applicable"]), reason: text }),
  ]);
}

export type Assessment = z.infer<ReturnType<typeof assessment>>;

export function assessmentBasis(value: Assessment, nested?: Assessment): "known" | "assumption" | undefined {
  const basis = value.status === "derived" ? value.basis : value.status;
  if (basis !== "known" && basis !== "assumption") return;
  if (!nested) return basis;

  const nestedBasis = assessmentBasis(nested);
  if (nestedBasis === undefined) return;
  return nestedBasis === "assumption" ? nestedBasis : basis;
}

export const ordering = z.strictObject({ expression: text, direction: z.enum(["asc", "desc"]), nulls: z.enum(["first", "last"]).optional() });
export const cardinality = z.enum(["1:1", "1:N", "N:1", "N:M"]);
export const relationshipCardinality = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("known"), value: cardinality, evidence: text }),
  z.strictObject({ status: z.literal("unknown"), reason: text }),
]);

export type ReportIssue = (path: (string | number)[], message: string) => void;

export function checkGraph(
  nodes: readonly { id: string; dependencies: readonly string[] }[],
  report: ReportIssue,
  path: (string | number)[],
) {
  const pending = new Map<string, number>();
  const consumers = new Map<string, string[]>();
  for (const [index, node] of nodes.entries()) {
    if (pending.has(node.id)) {
      report([...path, index, "id"], `Duplicate ID: ${node.id}`);
      return;
    }
    pending.set(node.id, node.dependencies.length);
  }
  for (const [index, node] of nodes.entries()) {
    for (const dependency of node.dependencies) {
      if (!pending.has(dependency)) {
        report([...path, index, "dependencies"], `Unknown dependency: ${dependency}`);
        return;
      }
      const dependents = consumers.get(dependency) ?? [];
      dependents.push(node.id);
      consumers.set(dependency, dependents);
    }
  }
  const ready = [...pending].filter(([, count]) => count === 0).map(([nodeId]) => nodeId);
  for (let index = 0; index < ready.length; index += 1) {
    for (const consumer of consumers.get(ready[index]) ?? []) {
      const count = (pending.get(consumer) ?? 0) - 1;
      pending.set(consumer, count);
      if (count === 0) ready.push(consumer);
    }
  }
  if (ready.length !== nodes.length) report(path, "Dependencies contain a cycle");
}

export function checkRefs(
  refs: readonly string[],
  available: ReadonlySet<string>,
  report: ReportIssue,
  path: (string | number)[],
) {
  refs.forEach((ref, index) => {
    if (!available.has(ref)) report([...path, index], `Unknown reference: ${ref}`);
  });
}

export function uniqueEntityIds(
  entries: readonly { id: string }[],
  report: ReportIssue,
  path: (string | number)[],
) {
  const result = new Set<string>();
  entries.forEach(({ id }, index) => {
    if (result.has(id)) report([...path, index, "id"], `Duplicate ID: ${id}`);
    result.add(id);
  });
  return result;
}
