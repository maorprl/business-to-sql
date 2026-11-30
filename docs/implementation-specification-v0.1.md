# Implementation Specification v0.1 — Business to SQL

Status: initial implementation specification, not yet validated or implemented. Read together with [product definition](product-definition-v0.1.md), [scope](prototype-scope-v0.1.md), [architecture](technical-architecture-v0.1.md), [stack](technology-stack-v0.1.md) and [active methodology](sql-decision-framework/README.md). Do not change methodology rules. Full methodology integration remains under review.

## 1. Data model
Use TypeScript and Zod. AnalysisState contains BusinessQuestion, DataSchema (optional), ProblemAnalysis, PatternMatch, Decision, SolutionPlan, SQLSolution, VisualExplanation and ValidationResult. Track revision, source references, knowledge version, and statuses: known, derived, assumption, missing, not applicable. The 17 analysis sections are defined by Problem Analysis v1.4; preserve their IDs and semantics. Store findings, decision IDs, pattern IDs, rules, dependencies and explanation. Do not infer keys or cardinality without evidence.
Expected result: output columns, grain, population, ordering, limit. Sources: sources, roles, grain, relationships, combination, population availability. Conditions: purpose/type, level, applicability, logical relations. Calculations: level, population, inter-row dependencies, calculation dependencies, rules. Detailed Zod contracts are DEV-02 deliverables.

## 2. Knowledge retrieval
Bundle authoritative Markdown with the deployed version. Load full active analysis specification for analysis. Load recognition index from integration stage 4 (35 IDs at the time of writing), map findings to 25 decision items and retrieve relevant family rules F1–F6, coordination H rules, alternative A rules and integration instructions, including dependencies and relevant rules not nominated by the model. Maintain source paths and commit/version traceability. Index is derived, not a new methodology. Validate index against authoritative sources; never silently omit unresolved references. No vector RAG.

## 3. Workflow
Working baseline: three AI calls per complete new question, subject to experimentation and free quotas.
1. Analysis: interpret the request, identify findings and material missing information; stop for clarification when necessary.
2. Recognition: identify relevant patterns and supplementary decisions. Code validates IDs, resolves rules and dependencies.
3. Solution: decisions, logical plan, SQL component selection, SQL, explanations and visual descriptions in structured output. Code validates structure, references and explicit constraints, renders visual output, commits the state revision.
No separate AI call for visuals by default. No unlimited retries; handle quota, unavailable model, invalid JSON and partial results explicitly. Only server-verified free OpenRouter models; never paid fallback. Model API secret server-side. Do not claim execution or semantic validation from structural checks. Use fixed model in evaluation. Follow-up messages update impacted state; invalidate derived SQL and visuals before reuse. Three calls are a design baseline, not a proven optimum.

## 4. API and UI
Proposed routes: POST /api/chat (message, schema, prior state and model selection; reply, updated state, errors), GET /api/models (eligible free models), POST /api/schema (input validation). Validate client input on server; do not trust client state as authority or secrets. Browser-local state for initial prototype; no Supabase required. UI: conversational chat, schema input, free model selector, analysis inspection panel and visual explanations integrated with the SQL explanation. No database connection or in-app SQL execution.

## 5. Visual SQL Explanation — mandatory
Explain the specific solution visually as well as textually. Support relevant views: relationship/ERD and cardinality; before/after transformations and grain; logical solution flow; calculation/CTE dependency graph; fan-out; window partitions/ranking; SQL annotation linking clauses to decisions and steps. Select only views that explain the current solution. Every completed solution must include at least one meaningful visual explanation; simple queries may need only a compact transformation or annotated flow.
VisualExplanation is a structured, validated descriptor collection, linked to the same state revision, with view type, title, relevant step/decision/source/SQL references, and typed data appropriate to the view (nodes/edges, columns/rows, annotations, etc.). Explicitly distinguish known schema from hypothetical schema and synthetic examples from actual data. Unknown cardinality stays unknown. Synthetic sample transformations must obey the operation and SQL semantics, including NULLs, ties and multiplicity where relevant. Never imply a physical execution plan or actual query result when no execution occurred.
React/SVG rendering, with React Flow optional if warranted. No image generation service. Use deterministic rendering and derive graph edges and references from the validated plan where possible. Check referential integrity, state revision, graph validity where applicable, and consistency of illustrative transformations. Invalid or stale descriptors must not render as valid; surface errors. Text remains available, diagrams readable, accessible and responsive.

## 6. Code organization
Proposed Next.js App Router structure: src/app, src/components (including visualizations), src/lib/{ai,knowledge,workflow,state,validation,visualization}, src/schemas, src/types, tests, fixtures, docs. Preserve existing repository files and adapt to actual project structure. Exact dependency versions and interfaces to be established during implementation.

## 7. Testing
Vitest unit/integration tests for schema contracts, retrieval coverage and references, workflow, state revisions, free-only policy, visual descriptors/rendering and errors. Test semantic accuracy separately against reviewed reference cases, including follow-up changes, SQL correctness, visual correspondence to the plan and query, synthetic transformations, fan-out, windows, unknown cardinality and stale revisions. Offline SQL execution on controlled fixtures when available, not in the product. Distinguish tests actually run from planned checks. Quantitative semantic acceptance thresholds remain open. No claim of independent methodology validation.

## 8. Development sequence
- DEV-01: Next.js/TypeScript scaffold, lint, typecheck, tests, env example, no live AI calls.
- DEV-02: detailed Data Model and Zod contracts including VisualExplanation.
- DEV-03: knowledge index and retrieval.
- DEV-04: OpenRouter and free-only guard.
- DEV-05: workflow controller including visual descriptor generation and validation.
- DEV-06: state management including visual invalidation.
- DEV-07: chat, inspection panel and visual explanation renderers.
- DEV-08: integration and evaluation tests including visual correctness.
- DEV-09: deployment and hands-on experimentation.
DEV-01 may continue unchanged; visualization is mandatory from the data-model stage onward. Do not mark tasks complete without evidence. This document records the initial implementation direction; detailed contracts and quantitative acceptance thresholds remain to be defined.

## 9. Implementation scope update — 2026-11-30

UX-01: define and review [UX/UI specification](ux-ui-specification-v0.1.md) before DEV-06/DEV-07 implementation. Hebrew-only UI and explanations; RTL layout with LTR SQL and identifiers. Replace developer form with conversational product interface, progressive disclosure of internal analysis, and friendly schema selection/import. Retain existing validated workflow and visual requirements.

DATA-01: BigQuery metadata-only schema import is an added prototype deliverable. Define its detailed contract before implementation, including server-side least-privilege credentials, project/dataset selection, explicit source provenance and refresh, table/column types and descriptions, declared keys and relationships only, and conversion to the existing DataSchema contract. Never send credentials to the browser or model; send only relevant selected metadata to the model. Do not infer cardinality from field names. No query execution, row retrieval or Dry Run at this stage. Prefer personal, free-tier-compatible operation; verify provider limits before enabling. Exact authentication and persistence design remains open. Schedule DATA-01 after UX-01 and coordinate with DEV-06/DEV-07. No change to methodology or existing data contracts without separate review.
