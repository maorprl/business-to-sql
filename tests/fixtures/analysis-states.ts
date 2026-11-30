import type { AnalysisState, ProblemAnalysis } from "../../src/schemas";

function known<T>(id: string, value: T) {
  return { id, assessment: { status: "known" as const, value, evidence: [{ kind: "user" as const, messageId: "message-1" }] } };
}

function notApplicable(id: string, reason: string) {
  return [{ id, assessment: { status: "not-applicable", reason } }] as const;
}

const base = {
  schemaVersion: "0.1",
  id: "conversation-1",
  revision: 1,
  knowledge: { commit: "0346b26cf9f9e482ee72b86890e584770853d7e3", analysisVersion: "1.4" },
  patternMatches: [],
  decisions: [],
} satisfies Partial<AnalysisState>;

export const aggregationWithoutSchema = {
  ...base,
  status: "partial",
  question: {
    id: "question-aggregate",
    text: "How many orders were placed each month?",
    messageId: "message-1",
    clarifications: [],
  },
  analysis: {
    methodologyVersion: "1.4",
    coverage: "partial",
    sections: {
      "1.1": [known("order-count-column", { name: "order_count", kind: "aggregated" } as const)],
      "1.2": [known("monthly-grain", { grain: "One row per month" })],
      "2.1": [{
        id: "order-source",
        assessment: { status: "assumption", value: { name: "orders", role: "Order events", requiredData: ["order timestamp"] }, reason: "Illustrative source only" },
      }],
      "2.2": [{ id: "order-grain-unknown", assessment: { status: "missing", reason: "Order uniqueness has not been confirmed" } }],
      "4.1": [{ id: "monthly-count", assessment: {
        status: "derived", value: { calculation: "Count orders", level: "Month", requiredBy: ["order_count"] },
        basedOn: ["order-count-column", "monthly-grain"], basis: "known", reason: "The requested output is a count per month",
      } }],
    },
  },
} satisfies AnalysisState;

export const rankingAwaitingClarification = {
  ...base,
  status: "partial",
  question: {
    id: "question-ranking",
    text: "Give me the latest order for each customer.",
    messageId: "message-1",
    clarifications: [],
  },
  analysis: {
    methodologyVersion: "1.4",
    coverage: "partial",
    sections: {
      "1.2": [known("customer-grain", { grain: "One row per customer with an order" })],
      "4.1": [known("latest-position", { calculation: "Position by order time", level: "Order within customer", requiredBy: ["latest order"] })],
      "4.5": [{ id: "missing-tie-policy", assessment: { status: "missing", reason: "No tie-breaker was supplied" } }],
    },
  },
  patternMatches: [{
    id: "ranking-match", patternId: "F4-P07", status: "recognized",
    findingIds: ["latest-position", "missing-tie-policy"], decisionItemIds: ["D19"], reason: "Selection depends on order within each customer",
  }],
  decisions: [{
    id: "ranking-choice", decisionItemId: "D19", status: "undetermined", findingIds: ["missing-tie-policy"],
    patternMatchIds: ["ranking-match"], dependencies: [], alternatives: [], rationale: "Clarify how to break ties",
    rules: [{ id: "H05", source: { path: "docs/sql-decision-framework/stages/sql-decision-framework-stage-3.md", anchor: "H05" } }],
  }],
} satisfies AnalysisState;

const reviewed = {
  "1.1": [
    known("region-column", { name: "region", kind: "existing" } as const),
    known("customer-column", { name: "customer_id", kind: "existing" } as const),
    known("order-count", { name: "order_count", kind: "aggregated" } as const),
    known("rank-column", { name: "region_rank", kind: "other-derived" } as const),
  ],
  "1.2": [known("output-grain", { grain: "One row per customer", population: "All customers, including those with no orders" })],
  "1.3": [...notApplicable("no-presentation-order", "No final ordering or limit was requested")],
  "2.1": [
    known("customers", { name: "customers", role: "All customers", requiredData: ["customer_id", "region"], tableId: "customers-table" }),
    known("orders", { name: "orders", role: "Order events", requiredData: ["order_id", "customer_id"], tableId: "orders-table" }),
  ],
  "2.2": [known("customer-source-grain", { sourceId: "customers", grain: "One row per customer" }),
    known("order-source-grain", { sourceId: "orders", grain: "One row per order" })],
  "2.3": [known("customers-orders", {
    fromSourceId: "customers", toSourceId: "orders", matchCondition: "customers.customer_id = orders.customer_id",
    cardinality: { status: "known" as const, value: "1:N" as const, evidence: [{ kind: "schema" as const, tableId: "customers-table", relationshipId: "orders-customer" }] },
  })],
  "2.4": [known("combine", { sourceIds: ["customers", "orders"], kind: "enrichment" as const, purpose: "Count each customer's orders" })],
  "2.5": [known("population-source", { population: "All customers", availability: "existing" as const, sourceIds: ["customers"] })],
  "3.1": [...notApplicable("no-filter", "There is no eligibility filter or conditional measure")],
  "3.2": [...notApplicable("no-condition-level", "There are no conditions to evaluate")],
  "3.3": [...notApplicable("no-condition-scope", "All customers appear")],
  "3.4": [...notApplicable("no-condition-relations", "There are no conditions to combine")],
  "4.1": [
    known("count-calc", { calculation: "Number of orders", level: "Customer", requiredBy: ["order_count", "region_rank"] }),
    known("rank-calc", { calculation: "Rank by count", level: "Customer within region", requiredBy: ["region_rank"] }),
  ],
  "4.2": [known("count-population", { calculationId: "count-calc", population: "Orders for each customer" }),
    known("rank-population", { calculationId: "rank-calc", population: "All customers in the same region" })],
  "4.3": [known("rank-order", {
    calculationId: "rank-calc", dependency: "Rank peers in the same region", partition: ["region"],
    ordering: [{ expression: "order_count", direction: "desc" as const }],
  })],
  "4.4": [known("rank-input", { calculationId: "rank-calc", dependencyIds: ["count-calc"] })],
  "4.5": [known("rank-ties", { calculationId: "rank-calc", topic: "ties", rule: "Ties share a rank and leave gaps" } as const),
    known("count-zero", { calculationId: "count-calc", topic: "no-activity", rule: "Count is zero when no order matches" } as const)],
} satisfies ProblemAnalysis["sections"];

const heading = "SELECT customer_id, region, order_count,";
const rankExpression = "RANK() OVER (PARTITION BY region ORDER BY order_count DESC)";
const query = `WITH customer_counts AS (
  SELECT c.customer_id, c.region, COUNT(o.order_id) AS order_count
  FROM customers AS c
  LEFT JOIN orders AS o ON c.customer_id = o.customer_id
  GROUP BY c.customer_id, c.region
)
${heading}
  ${rankExpression} AS region_rank
FROM customer_counts`;

const binding = { revision: 1, solutionId: "sql-1" };
const visualBase = { operationIds: ["count-orders", "rank-customers"], decisionIds: ["count-method", "rank-method"], sourceIds: ["customers", "orders"], clauseIds: ["rank-clause"] };
const relationship = {
  fromSourceId: "customers", toSourceId: "orders",
  basis: { kind: "schema", relationshipId: "orders-customer" },
  cardinality: { status: "known", value: "1:N", evidence: "Supplied schema and relationship description" },
} as const;
const example = {
  origin: { kind: "synthetic", label: "Synthetic customer and order data" },
  before: [
    { grain: "Customer", columns: ["customer_id"], rows: [[1], [2]] },
    { grain: "Order", columns: ["order_id", "customer_id"], rows: [[10, 1], [11, 1]] },
  ],
  after: { grain: "Customer", columns: ["customer_id", "order_count"], rows: [[1, 2], [2, 0]] },
} satisfies Extract<NonNullable<AnalysisState["visualExplanation"]>["views"][number], { kind: "transformation" }>["example"];

export const regionalCustomerRanking = {
  ...base,
  status: "complete",
  question: {
    id: "question-region",
    text: "For every customer, count orders including zero and rank customers within their region. Ties share a rank with gaps.",
    messageId: "message-1",
    clarifications: [],
  },
  dataSchema: {
    id: "retail-schema", origin: "supplied", evidence: "Schema supplied for this synthetic fixture",
    tables: [
      { id: "customers-table", name: "customers", columns: [{ id: "customer_id", name: "customer_id", type: "INT64", nullable: false }, { id: "region", name: "region", type: "STRING" }],
        keys: [{ kind: "primary", columns: ["customer_id"], evidence: "Provided DDL" }] },
      { id: "orders-table", name: "orders", columns: [{ id: "order_id", name: "order_id", type: "INT64", nullable: false }, { id: "customer_id", name: "customer_id", type: "INT64" }],
        keys: [{ kind: "primary", columns: ["order_id"], evidence: "Provided DDL" }] },
    ],
    relationships: [{ id: "orders-customer", fromTable: "customers-table", toTable: "orders-table",
      columnPairs: [{ from: "customer_id", to: "customer_id" }], cardinality: relationship.cardinality }],
  },
  analysis: { methodologyVersion: "1.4", coverage: "reviewed", sections: reviewed },
  patternMatches: [
    { id: "count-match", patternId: "F4-P02", status: "recognized", decisionItemIds: ["D17"], findingIds: ["count-calc"], reason: "One count per customer" },
    { id: "rank-match", patternId: "F4-P07", status: "recognized", decisionItemIds: ["D19"], findingIds: ["rank-calc", "rank-ties"], reason: "Rank requested within region" },
  ],
  decisions: [
    { id: "count-method", decisionItemId: "D17", status: "selected", selectedAlternativeId: "left-count",
      rationale: "Preserve every customer and count only matched order IDs", findingIds: ["count-calc", "count-zero"], patternMatchIds: ["count-match"], dependencies: [],
      rules: [{ id: "H07", source: { path: "docs/sql-decision-framework/stages/sql-decision-framework-stage-3.md", anchor: "H07" } }],
      alternatives: [{ id: "left-count", components: ["LEFT JOIN", "GROUP BY", "COUNT(o.order_id)"], status: "applicable", reason: "Order IDs are non-NULL", rules: [] }] },
    { id: "rank-method", decisionItemId: "D19", status: "selected", selectedAlternativeId: "rank",
      rationale: "RANK shares a value for ties and leaves gaps", findingIds: ["rank-calc", "rank-ties"], patternMatchIds: ["rank-match"], dependencies: ["count-method"],
      rules: [{ id: "F4-R12", source: { path: "docs/sql-decision-framework/families/sql-decision-framework-F4.md", anchor: "F4-R12" } }],
      alternatives: [{ id: "rank", components: ["RANK", "PARTITION BY"], status: "applicable", reason: "Rank uses the requested tie policy", rules: [] }] },
  ],
  plan: {
    id: "plan-1", revision: 1, status: "complete", unresolvedDecisionIds: [],
    operations: [
      { id: "count-orders", purpose: "Count matched orders per customer", sourceIds: ["customers", "orders"], dependencies: [],
        findingIds: ["count-calc", "count-zero"], inputFindingIds: ["count-calc", "count-zero"], decisionIds: ["count-method"], calculationIds: ["count-calc"], components: ["LEFT JOIN", "GROUP BY", "COUNT"],
        output: { columns: ["customer_id", "region", "order_count"], grain: "Customer", population: "All customers" }, constraints: ["Preserve customers without orders"] },
      { id: "rank-customers", purpose: "Rank counts within each region", sourceIds: [], dependencies: ["count-orders"],
        findingIds: ["rank-calc", "rank-input", "rank-ties"], inputFindingIds: ["rank-input", "rank-ties"], decisionIds: ["rank-method"], calculationIds: ["rank-calc"], components: ["RANK"],
        output: { columns: ["customer_id", "region", "order_count", "region_rank"], grain: "Customer", population: "All customers" }, constraints: ["Ties share ranks"] },
    ],
  },
  sql: { id: "sql-1", revision: 1, planId: "plan-1", dialect: "bigquery", kind: "schema-adapted", schemaId: "retail-schema", query,
    why: "Count matched orders without losing customers, then rank within the already aggregated customer rows.",
    clauses: [
      { id: "counts-clause", excerpt: "COUNT(o.order_id)", start: query.indexOf("COUNT(o.order_id)"), end: query.indexOf("COUNT(o.order_id)") + "COUNT(o.order_id)".length,
        operationIds: ["count-orders"], decisionIds: ["count-method"], explanation: "Counts matched orders only" },
      { id: "rank-clause", excerpt: rankExpression, start: query.indexOf(rankExpression), end: query.indexOf(rankExpression) + rankExpression.length,
        operationIds: ["rank-customers"], decisionIds: ["rank-method"], explanation: "Ranks each customer among others in the same region" },
    ],
  },
  visualExplanation: {
    solution: binding,
    views: [
      { ...visualBase, id: "erd", kind: "erd", title: "Customer and order relationship", purpose: "Show the one-to-many match", relationships: [relationship] },
      { ...visualBase, id: "fan-out", kind: "fan-out", title: "Rows at the join", purpose: "Explain why customer rows can repeat before aggregation",
        relationship, effectOnMultiplicity: "A customer's joined row repeats for every matched order" },
      { ...visualBase, id: "before-after", kind: "transformation", title: "Orders to customer counts", purpose: "Show zero for the customer who placed no orders", example },
      { ...visualBase, id: "flow", kind: "solution-flow", coverage: { kind: "complete" }, title: "Count then rank", purpose: "Explain the order of operations", nodes: [
        { id: "count", label: "Count matched orders", operationId: "count-orders", dependencies: [] },
        { id: "rank", label: "Rank customers", operationId: "rank-customers", dependencies: ["count"] },
      ] },
      { ...visualBase, id: "deps", kind: "dependency-graph", coverage: { kind: "complete" }, title: "Rank calculation inputs", purpose: "Trace the count used for ranking", nodes: [
        { id: "counts-cte", kind: "cte", label: "customer_counts", operationId: "count-orders", dependencies: [] },
        { id: "rank", kind: "calculation", label: "Regional rank", operationId: "rank-customers", calculationId: "rank-calc", dependencies: ["counts-cte"] },
      ] },
      { ...visualBase, id: "window", kind: "window", title: "Regional window", purpose: "Show how peers share a rank", functions: [
        { expression: rankExpression, partitionBy: ["region"], orderBy: [{ expression: "order_count", direction: "desc" }], tiePolicy: "Shared ranks with gaps" },
      ] },
      { ...visualBase, id: "sql-notes", kind: "sql-annotations", title: "Where the rank is computed", purpose: "Connect the SQL to the decision", annotations: [
        { clauseId: "rank-clause", operationId: "rank-customers", decisionIds: ["rank-method"], explanation: "The window is applied after counting" },
      ] },
    ],
  },
  validation: { revision: 1, solution: binding, assumptionFindingIds: [], missingFindingIds: [], openIssues: [], checks: [
    { id: "offline-check", stage: "sql", method: "offline-execution", status: "not-run", description: "Execute on a controlled fixture", findingIds: [], operationIds: [] },
  ] },
} satisfies AnalysisState;
