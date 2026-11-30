import type { ProblemAnalysis } from "./problem-analysis";
import type { ReportIssue } from "./shared";
import type { SolutionPlan } from "./solution";
import type { VisualDescriptor } from "./visual-explanation";

type GraphView = Extract<VisualDescriptor, { kind: "solution-flow" | "dependency-graph" }>;

export function checkVisualGraph(
  view: GraphView,
  operations: ReadonlyMap<string, SolutionPlan["operations"][number]>,
  analysis: ProblemAnalysis,
  report: ReportIssue,
  path: (string | number)[],
) {
  const shownOperations = new Set(view.operationIds);
  if (view.coverage.kind === "complete" && [...operations.keys()].some((id) => !shownOperations.has(id))) {
    report([...path, "coverage"], "Complete graph must include every plan operation");
  }

  const calculationDependencies = new Map<string, Set<string>>();
  analysis.sections["4.4"]?.forEach(({ assessment }) => {
    if (!("value" in assessment)) return;
    const { calculationId, dependencyIds } = assessment.value;
    const dependencies = calculationDependencies.get(calculationId) ?? new Set<string>();
    dependencyIds.forEach((id) => dependencies.add(id));
    calculationDependencies.set(calculationId, dependencies);
  });

  const nodes = new Map(view.nodes.map((node) => [node.id, {
    ...node,
    calculationId: "calculationId" in node && typeof node.calculationId === "string" ? node.calculationId : undefined,
  }] as const));
  const shownCalculations = new Set([...nodes.values()].flatMap((node) => node.calculationId ? [node.calculationId] : []));
  const operationEdges = new Map<string, Set<string>>();
  const calculationEdges = new Map<string, Set<string>>();

  [...nodes.values()].forEach((node, index) => {
    const nodePath = [...path, "nodes", index];
    const operation = operations.get(node.operationId);
    if (node.calculationId && !operation?.calculationIds.includes(node.calculationId)) {
      report([...nodePath, "calculationId"], "Calculation does not belong to this operation");
    }
    const opInputs = operationEdges.get(node.operationId) ?? new Set<string>();
    const calcInputs = node.calculationId ? calculationEdges.get(node.calculationId) ?? new Set<string>() : undefined;
    for (const input of node.dependencies) {
      const dependency = nodes.get(input);
      if (!dependency) continue; // Local node references are checked in the descriptor.
      const planEdge = operation?.dependencies.includes(dependency.operationId);
      const calculationEdge = node.calculationId && dependency.calculationId &&
        calculationDependencies.get(node.calculationId)?.has(dependency.calculationId);
      if (node.calculationId && dependency.calculationId && !calculationEdge) {
        report([...nodePath, "dependencies"], "Edge between calculation nodes must match a calculation dependency");
      }
      if (node.operationId !== dependency.operationId && !planEdge && !calculationEdge) {
        report([...nodePath, "dependencies"], "Graph edge does not match a plan or calculation dependency");
      }
      opInputs.add(dependency.operationId);
      if (dependency.calculationId) calcInputs?.add(dependency.calculationId);
    }
    operationEdges.set(node.operationId, opInputs);
    if (node.calculationId && calcInputs) calculationEdges.set(node.calculationId, calcInputs);
  });

  for (const operationId of shownOperations) {
    for (const input of operations.get(operationId)?.dependencies ?? []) {
      if (shownOperations.has(input) && !operationEdges.get(operationId)?.has(input)) {
        report([...path, "nodes"], `Missing depicted operation dependency: ${operationId} depends on ${input}`);
      }
    }
  }
  for (const calculationId of shownCalculations) {
    for (const input of calculationDependencies.get(calculationId) ?? []) {
      if (shownCalculations.has(input) && !calculationEdges.get(calculationId)?.has(input)) {
        report([...path, "nodes"], `Missing depicted calculation dependency: ${calculationId} depends on ${input}`);
      }
    }
  }
}
