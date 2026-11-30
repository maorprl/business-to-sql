import { AnalysisSectionIdSchema, ProblemAnalysisSchema, type PatternMatch, type ProblemAnalysis } from "../../src/schemas";
import type { WorkflowRequest } from "../../src/workflow/contracts";
import type { SolutionDraft } from "../../src/workflow/drafts";
import { regionalCustomerRanking } from "./analysis-states";

export const fixtureModel = "example/workflow:free";
export type WorkflowCase = {
  name: string;
  request: WorkflowRequest;
  analysis: ProblemAnalysis;
  matches: PatternMatch[];
  draft: SolutionDraft;
  expectedSql: string[];
  retrievedRule?: string;
};

const userEvidence = [{ kind: "user", messageId: "question-message" }];
function known(id: string, value: unknown) {
  return { id, assessment: { status: "known", value, evidence: userEvidence } };
}
function assumption(id: string, value: unknown) {
  return { id, assessment: { status: "assumption", value, reason: "Use an illustrative source and verify the schema before execution." } };
}

function reviewed(sections: Record<string, unknown>): ProblemAnalysis {
  const empty = Object.fromEntries(AnalysisSectionIdSchema.options.map((section) => [section, [{
    id: `na-${section}`, assessment: { status: "not-applicable", reason: "This aspect is not required by this example." },
  }]]));
  return ProblemAnalysisSchema.parse({ methodologyVersion: "1.4", coverage: "reviewed", sections: { ...empty, ...sections } });
}

type CaseSpec = {
  name: string; question: string; query: string; components: string[]; grain: string; output: string[];
  predicate?: string; grouped?: boolean; having?: boolean;
};

function singleSource(spec: CaseSpec): WorkflowCase {
  const pattern = spec.having ? "F3-P02" : spec.grouped ? "F4-P02" : "F3-P01";
  const item = spec.having ? "D13" : spec.grouped ? "D17" : "D12";
  const anchorFinding = spec.having ? "condition-level" : spec.grouped ? "count" : "condition";
  const sections: Record<string, unknown> = {
    "1.1": spec.output.map((name, index) => known(`output-${index}`, {
      name, kind: name === "order_count" ? "aggregated" : "existing",
    })),
    "1.2": [known("grain", { grain: spec.grain })],
    "2.1": [assumption("orders-source", { name: "orders", role: "Order events", requiredData: spec.output })],
    "2.2": [assumption("order-grain", { sourceId: "orders-source", grain: "One row per order" })],
  };
  if (spec.grouped) {
    sections["4.1"] = [known("count", { calculation: "Count orders", level: "region", requiredBy: ["order_count"] })];
    sections["4.2"] = [known("calc-population", { calculationId: "count", population: "All orders contributing to each region" })];
  }
  if (spec.predicate) {
    sections["3.1"] = [known("condition", { condition: spec.predicate, purpose: "filtering", kind: "predicate" })];
    sections["3.2"] = [known("condition-level", {
      conditionId: "condition", level: spec.having ? "region" : "order", calculationIds: spec.having ? ["count"] : [],
    })];
    sections["3.3"] = [known("condition-scope", { conditionId: "condition", scope: "output-population", appliesTo: "Qualifying rows" })];
  }
  return {
    name: spec.name, request: { modelId: fixtureModel, question: spec.question }, analysis: reviewed(sections),
    matches: [{ id: "match", status: "recognized", patternId: pattern, decisionItemIds: [item], findingIds: [anchorFinding], reason: spec.question }],
    draft: {
      blockingIssue: null,
      decisions: [{
        id: "decision", decisionItemId: item, rationale: spec.question, findingIds: [anchorFinding], patternMatchIds: ["match"],
        rules: [], dependencies: [], status: "selected", selectedAlternativeId: "choice",
        alternatives: [{ id: "choice", components: spec.components, status: "applicable", rules: [], reason: "Matches the requested level" }],
      }],
      operations: [{
        id: "query-operation", purpose: spec.question, sourceIds: ["orders-source"], dependencies: [], findingIds: ["grain", anchorFinding],
        inputFindingIds: ["orders-source"], decisionIds: ["decision"], calculationIds: spec.grouped ? ["count"] : [],
        components: spec.components, constraints: [],
        output: { columns: spec.output, grain: spec.grain, population: "Qualifying results" },
      }],
      sql: {
        kind: "conditional-example", query: spec.query, why: spec.question, assumptions: ["orders represents one row per order in the example."],
        clauses: [{ id: "query-explanation", excerpt: spec.query, operationIds: ["query-operation"], decisionIds: ["decision"], explanation: "Uses the requested population and grain." }],
      },
    },
    expectedSql: spec.components,
  };
}

const filter = singleSource({
  name: "single-source filtering without schema", question: "List the order IDs of paid orders.",
  query: "SELECT order_id FROM orders WHERE status = 'paid'", components: ["SELECT", "WHERE"],
  grain: "One row per qualifying order", output: ["order_id"], predicate: "Status is paid",
});
const aggregation = singleSource({
  name: "grouped aggregation", question: "Count orders for each represented region.",
  query: "SELECT region, COUNT(*) AS order_count FROM orders GROUP BY region", grouped: true,
  components: ["COUNT", "GROUP BY"], grain: "One row per represented region", output: ["region", "order_count"],
});
const aggregateFilter = singleSource({
  name: "filter on a calculated result", question: "Which regions have at least three orders?",
  query: "SELECT region, COUNT(*) AS order_count FROM orders GROUP BY region HAVING COUNT(*) >= 3", grouped: true, having: true,
  components: ["GROUP BY", "HAVING"], grain: "One row per qualifying region", output: ["region", "order_count"], predicate: "At least three orders",
});

const ranking = regionalCustomerRanking;
function savedRanking(): WorkflowCase {
  const analysis = ProblemAnalysisSchema.parse(JSON.parse(JSON.stringify(ranking.analysis).replaceAll('"message-1"', '"question-message"')));
  return {
    name: "JOIN population preservation and multi-stage calculation",
    request: { modelId: fixtureModel, question: ranking.question.text, dataSchema: ranking.dataSchema },
    analysis, matches: ranking.patternMatches, expectedSql: ["LEFT JOIN", "COUNT(o.order_id)", "RANK() OVER"],
    retrievedRule: "H03",
    draft: {
      blockingIssue: null,
      decisions: ranking.decisions.map((decision) => ({
        ...decision,
        rules: decision.rules.map(({ id }) => id),
        alternatives: decision.alternatives.map((alternative) => ({ ...alternative, rules: alternative.rules.map(({ id }) => id) })),
      })),
      operations: ranking.plan.operations,
      sql: {
        kind: "schema-adapted", query: ranking.sql.query, why: ranking.sql.why, assumptions: [],
        clauses: ranking.sql.clauses.map(({ id, excerpt, operationIds, decisionIds, explanation }) =>
          ({ id, excerpt, operationIds, decisionIds, explanation })),
      },
    },
  };
}

function fanOutCase(): WorkflowCase {
  const question = "For every order, report items and total payments including orders with no activity.";
  const query = [
    "WITH item_counts AS (SELECT order_id, COUNT(*) AS item_count FROM items GROUP BY order_id),",
    "payment_totals AS (SELECT order_id, SUM(amount) AS total FROM payments GROUP BY order_id)",
    "SELECT o.order_id, COALESCE(i.item_count, 0) AS item_count, COALESCE(p.total, 0) AS total",
    "FROM orders o LEFT JOIN item_counts i USING (order_id) LEFT JOIN payment_totals p USING (order_id)",
  ].join("\n");
  const output = { columns: ["order_id", "item_count", "total"], grain: "One row per order", population: "All orders" };
  const analysis = reviewed({
    "1.2": [known("order-grain", { grain: output.grain, population: output.population })],
    "2.1": ["orders", "items", "payments"].map((source) =>
      assumption(source, { name: source, role: source, requiredData: ["order_id"] })),
    "2.3": ["items", "payments"].map((source) =>
      assumption(`relation-${source}`, { fromSourceId: "orders", toSourceId: source, matchCondition: "order_id",
        cardinality: { status: "assumption", value: "1:N", reason: "Assumed for the example" } })),
    "4.1": [known("count-items", { calculation: "Count items", level: "order", requiredBy: ["item_count"] }),
      known("sum-payments", { calculation: "Total payments", level: "order", requiredBy: ["total"] })],
  });
  const intermediate = [{ id: "group-items", source: "items", calc: "count-items", component: "COUNT(*)", column: "item_count" },
    { id: "group-payments", source: "payments", calc: "sum-payments", component: "SUM(amount)", column: "total" }];
  return {
    name: "fan-out prevention with parallel aggregation", request: { modelId: fixtureModel, question }, analysis,
    matches: [{ id: "parallel", patternId: "F5-P05", status: "recognized", reason: "Independent measures", findingIds: ["count-items", "sum-payments"], decisionItemIds: ["D24"] }],
    expectedSql: ["item_counts", "payment_totals", "LEFT JOIN"], retrievedRule: "H03",
    draft: {
      blockingIssue: null,
      decisions: [{
        id: "safe-join", decisionItemId: "D24", rationale: "Independent aggregations avoid multiplying child rows",
        findingIds: ["relation-items", "relation-payments"], patternMatchIds: ["parallel"], rules: ["H03"], dependencies: [],
        status: "selected", selectedAlternativeId: "pre-aggregate",
        alternatives: [{ id: "pre-aggregate", components: ["GROUP BY", "LEFT JOIN"], status: "applicable", reason: "Both aggregate results are unique per order", rules: ["A19"] }],
      }],
      operations: [
        ...intermediate.map(({ id, source, calc, component, column }) => ({
          id, purpose: `Summarize ${source}`, sourceIds: [source], dependencies: [], findingIds: [calc], inputFindingIds: [source],
          decisionIds: ["safe-join"], calculationIds: [calc], components: [component, "GROUP BY"], constraints: [],
          output: { ...output, columns: ["order_id", column], population: `Orders represented in ${source}` },
        })),
        { id: "combine", purpose: "Join per-order measures to all orders", sourceIds: ["orders"], dependencies: intermediate.map(({ id }) => id),
          findingIds: ["order-grain"], inputFindingIds: ["orders"], decisionIds: ["safe-join"], calculationIds: [],
          components: ["LEFT JOIN", "COALESCE"], constraints: ["Preserve every order"], output },
      ],
      sql: {
        kind: "conditional-example", query, why: "Aggregate each child first, then preserve orders with left joins",
        assumptions: ["Child rows belong to one order, and missing activity is represented as zero."],
        clauses: [
          ...intermediate.map(({ id, component }) => ({ id: `clause-${id}`, excerpt: component,
            operationIds: [id], decisionIds: ["safe-join"], explanation: "Summarize before joining" })),
          { id: "clause-combine", excerpt: "LEFT JOIN item_counts i USING (order_id) LEFT JOIN payment_totals p USING (order_id)",
            operationIds: ["combine"], decisionIds: ["safe-join"], explanation: "Preserve all orders" },
        ],
      },
    },
  };
}

export const workflowCases = [filter, aggregation, aggregateFilter, savedRanking(), fanOutCase()];
