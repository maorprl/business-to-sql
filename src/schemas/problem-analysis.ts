import { z } from "zod";
import { assessment, assessmentBasis, cardinality, checkGraph, checkRefs, id, ids, ordering, text, type Assessment } from "./shared";

function section<T extends z.ZodType>(value: T) {
  return z.array(z.strictObject({ id, assessment: assessment(value) })).min(1).optional();
}

const sections = z.strictObject({
  "1.1": section(z.strictObject({
    name: text,
    kind: z.enum(["existing", "row-level-derived", "aggregated", "other-derived"]),
    position: z.int().positive().optional(),
    format: text.optional(),
  })),
  "1.2": section(z.strictObject({ grain: text, population: text.optional() })),
  "1.3": section(z.strictObject({
    ordering: z.array(ordering).min(1).optional(),
    limit: z.int().nonnegative().optional(),
    tiePolicy: text.optional(),
  }).refine((value) => value.ordering !== undefined || value.limit !== undefined, "Specify ordering or a limit")),
  "2.1": section(z.strictObject({ name: text, role: text, requiredData: z.array(text), tableId: id.optional() })),
  "2.2": section(z.strictObject({ sourceId: id, grain: text, uniquenessOrMultiplicity: text.optional(), alignment: text.optional() })),
  "2.3": section(z.strictObject({ fromSourceId: id, toSourceId: id, matchCondition: text, cardinality: assessment(cardinality), viaSourceIds: ids.optional() })),
  "2.4": section(z.strictObject({ sourceIds: ids, kind: z.enum(["enrichment", "union", "comparison", "combinations"]), purpose: text })),
  "2.5": section(z.strictObject({ population: text, availability: z.enum(["existing", "grouped", "completion-needed", "generation-needed"]), sourceIds: ids })),
  "3.1": section(z.strictObject({
    condition: text,
    purpose: z.enum(["filtering", "conditional-calculation", "classification"]),
    kind: z.enum(["predicate", "existence", "non-existence", "full-existence", "membership", "ordered-selection", "quantity-limit", "other"]),
  })),
  "3.2": section(z.strictObject({ conditionId: id, level: text, calculationIds: ids })),
  "3.3": section(z.strictObject({
    conditionId: id,
    scope: z.enum(["source-or-match", "output-population", "metric", "intermediate-calculation"]),
    appliesTo: text,
  })),
  "3.4": section(z.strictObject({ conditionIds: ids.refine((items) => items.length >= 2), relationship: text })),
  "4.1": section(z.strictObject({ calculation: text, level: text, requiredBy: z.array(text) })),
  "4.2": section(z.strictObject({ calculationId: id, population: text, details: text.optional() })),
  "4.3": section(z.strictObject({
    calculationId: id,
    dependency: text,
    partition: z.array(text).optional(),
    ordering: z.array(ordering).min(1).optional(),
    frame: text.optional(),
    basis: z.enum(["record-position", "time-period"]).optional(),
  })),
  "4.4": section(z.strictObject({ calculationId: id, dependencyIds: ids.refine((items) => items.length > 0) })),
  "4.5": section(z.strictObject({
    calculationId: id,
    topic: z.enum(["metric", "counting", "frequency-weight", "null", "no-activity", "ties", "denominator", "division-by-zero", "classification", "missing-period", "precision", "other"]),
    rule: text,
  })),
});

export const AnalysisSectionIdSchema = sections.keyof();

export const ProblemAnalysisSchema = z.strictObject({
  methodologyVersion: z.literal("1.4"),
  coverage: z.enum(["partial", "reviewed"]),
  sections,
}).superRefine(({ coverage, sections }, ctx) => {
  const report = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const findings = Object.values(sections).flatMap((items) => (items ?? []).map(({ id, assessment }) => ({ id, assessment })));
  if (coverage === "reviewed") {
    for (const section of AnalysisSectionIdSchema.options) {
      if (!sections[section]) report(["sections", section], "Reviewed analysis accounts for this section");
    }
  }
  const assessments = new Map(findings.map(({ id, assessment }) => [id, assessment]));
  const nested = new Map((sections["2.3"] ?? []).flatMap(({ id, assessment }) =>
    "value" in assessment ? [[id, assessment.value.cardinality] as const] : [],
  ));
  const available = new Set(findings.filter(({ id, assessment }) => assessmentBasis(assessment, nested.get(id)) !== undefined).map(({ id }) => id));
  const graph = findings.map(({ id, assessment }) => ({
    id,
    dependencies: [
      ...(assessment.status === "derived" ? assessment.basedOn : []),
      ...(nested.get(id)?.status === "derived" ? [`${id}#cardinality`] : []),
    ],
  }));
  for (const [id, cardinality] of nested) {
    if (cardinality.status === "derived") graph.push({ id: `${id}#cardinality`, dependencies: cardinality.basedOn });
  }
  checkGraph(graph, report, ["sections"]);

  function checkDerivation(assessment: Assessment, path: (number | string)[]) {
    if (assessment.status !== "derived") return;
    checkRefs(assessment.basedOn, available, report, [...path, "basedOn"]);
    const assumptionBased = assessment.basedOn.some((id) => {
      const input = assessments.get(id);
      return input && assessmentBasis(input, nested.get(id)) === "assumption";
    });
    if (assessment.basis !== (assumptionBased ? "assumption" : "known")) {
      report([...path, "basis"], "Derived basis must reflect the provenance of its inputs");
    }
  }
  for (const [section, items] of Object.entries(sections)) {
    items?.forEach(({ assessment }, index) => checkDerivation(assessment, ["sections", section, index, "assessment"]));
  }
  sections["2.3"]?.forEach(({ assessment }, index) => {
    if (!("value" in assessment)) return;
    const path = ["sections", "2.3", index, "assessment", "value", "cardinality"];
    const cardinality = assessment.value.cardinality;
    checkDerivation(cardinality, path);
    if (assessmentBasis(assessment) === "assumption" && assessmentBasis(cardinality) === "known") {
      report(path, "Cardinality cannot be known for an assumed relationship");
    }
  });

  function check(section: string, index: number, refs: string[], target: keyof typeof sections) {
    checkRefs(refs, new Set(sections[target]?.filter((item) => available.has(item.id)).map((item) => item.id)), report, ["sections", section, index, "assessment", "value"]);
  }
  function values<Key extends keyof typeof sections>(section: Key) {
    type Value = Extract<NonNullable<(typeof sections)[Key]>[number]["assessment"], { value: unknown }>["value"];
    return (sections[section] ?? []).flatMap(({ assessment }, index) =>
      "value" in assessment ? [{ value: assessment.value as Value, index }] : [],
    );
  }

  values("2.2").forEach(({ value, index }) => check("2.2", index, [value.sourceId], "2.1"));
  values("2.3").forEach(({ value, index }) => check("2.3", index, [value.fromSourceId, value.toSourceId, ...(value.viaSourceIds ?? [])], "2.1"));
  values("2.4").forEach(({ value, index }) => check("2.4", index, value.sourceIds, "2.1"));
  values("2.5").forEach(({ value, index }) => check("2.5", index, value.sourceIds, "2.1"));
  values("3.2").forEach(({ value, index }) => {
    check("3.2", index, [value.conditionId], "3.1");
    check("3.2", index, value.calculationIds, "4.1");
  });
  values("3.3").forEach(({ value, index }) => check("3.3", index, [value.conditionId], "3.1"));
  values("3.4").forEach(({ value, index }) => check("3.4", index, value.conditionIds, "3.1"));
  values("4.2").forEach(({ value, index }) => check("4.2", index, [value.calculationId], "4.1"));
  values("4.3").forEach(({ value, index }) => check("4.3", index, [value.calculationId], "4.1"));
  values("4.5").forEach(({ value, index }) => check("4.5", index, [value.calculationId], "4.1"));
  const dependencies = values("4.4");
  dependencies.forEach(({ value, index }) => check("4.4", index, [value.calculationId, ...value.dependencyIds], "4.1"));
  checkGraph((sections["4.1"] ?? []).map(({ id }) => ({
    id,
    dependencies: [...new Set(dependencies.filter(({ value }) => value.calculationId === id).flatMap(({ value }) => value.dependencyIds))],
  })), report, ["sections", "4.4"]);
});

export type ProblemAnalysis = z.infer<typeof ProblemAnalysisSchema>;
