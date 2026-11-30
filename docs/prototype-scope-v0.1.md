# Business to SQL — Prototype Scope v0.1

**Date:** 2026-11-29. **Status:** approved initial product scope; implementation and validation not started.
This scope supersedes the analysis-only prototype scope in the historical product roadmap (2026-11-27), without modifying methodology or declaring its integration review complete.

## Objective
Build an independent, interactive AI SQL advisor covering the full analytical workflow, with minimal infrastructure and UI. The prototype is for hands-on product experimentation, not commercial release.

## In scope
- Standalone conversational interface accepting a natural-language business question.
- Optional supplied schema; useful conditional analysis without schema, with explicit assumptions and unresolved facts.
- Full available methodology: problem analysis, pattern recognition, decisions, SQL component selection, SQL generation, validation and explanation (why the approach; how the query works).
- Follow-up questions, clarification only when materially necessary, changes to requirements, structured analysis state alongside conversation history.
- BigQuery as the initial SQL dialect; the fdb schema as the initial test environment, without hardcoding the product to fdb.
- Chat plus an inspection panel for expected result, unit of analysis, sources, conditions, calculations, decisions/components and validation; exact layout remains open.
- **Visual SQL Explanation (mandatory):** query-specific solution flow, before/after data transformations, source relationships/cardinality, calculation/CTE dependencies, fan-out, window partitions/ranking and SQL annotations as applicable. Render relevant visuals alongside textual explanations; synthetic examples must be labeled, unknown relationships remain unknown, and no unexecuted result may be presented as actual data.
- Structured retrieval from GitHub methodology documents; hybrid AI/code workflow; JSON intermediate outputs; basic programmatic checks and evaluation logging.

## Out of scope
Direct database connections and in-app SQL execution; multi-dialect support; user registration and roles; billing; full deterministic rules engine; vector RAG; query performance optimization; commercial-grade UI. Offline execution on controlled fixtures may be used by evaluation, distinct from product execution.

## Testing progression
1. Retrieval, filtering, ordering and limits.
2. Row-level derivations, CASE, DISTINCT.
3. Aggregations, GROUP BY, HAVING.
4. JOIN, EXISTS, cardinality, fan-out.
5. Subqueries, CTE, multi-stage calculations.
6. Window functions and complex dependencies.

The full available methodology remains accessible; this is a test progression, not a restriction on the knowledge base. Existing unresolved methodology gaps remain explicit.

## Acceptance objectives
Correct interpretation; consistent methodology application; justified SQL component selection; business-correct SQL; faithful textual and visual explanation consistent with the same solution revision; correct follow-up state transitions; traceability of errors to a stage. Quantitative thresholds and independent evaluation corpus remain to be defined. No claims of execution or verified schema when not performed.

## References and next step
[Product definition](product-definition-v0.1.md), [Technical architecture v0.1](technical-architecture-v0.1.md), [Active methodology](sql-decision-framework/README.md), [case study 01](product-research/case-studies/01/learning-session.html).
Next: choose technology stack and define implementation contracts, then implement and test. Methodology integration review remains open; product experiments do not constitute independent methodology validation.

## Scope update — 2026-11-30

Hebrew-only personal Alpha: Hebrew UI and explanations, RTL layout, LTR SQL and identifiers. A usable conversational product interface is an acceptance requirement, not merely a developer form. Schema entry must not require JSON. Add BigQuery metadata-only connection and schema import, with an optional selected source retained during the conversation; retain manual schema input and no-schema mode. This explicitly supersedes the earlier exclusion of direct database connections only for metadata discovery. No query execution or data-row retrieval in the prototype; Dry Run is deferred. Use free-only AI and no additional paid service. See [UX/UI specification](ux-ui-specification-v0.1.md). UX-01 precedes further state/UI implementation; DEV-05 live JOIN acceptance remains a separate gate until verified.
