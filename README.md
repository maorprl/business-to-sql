# Business to SQL

> **Current methodology checkpoint (2026-11-28):** See the [SQL Decision Framework documentation](docs/sql-decision-framework/README.md). Integration (Stage 4 of the framework development roadmap) is under completeness review; independent validation has not started. The product development plan below is retained as historical context and is not the current methodology status.

An interactive AI-powered SQL advisor for business analysts. Beyond generating SQL, the product explains **why a particular SQL approach was chosen** and **how each part of the resulting query answers the business question**.

## Current status

**Incremental product development — initial prototype planned, not yet built.** The conceptual baseline for methodology Stages 1–3 and the core product requirements are documented. No technology stack or software architecture has been selected.

## Goal

Translate a business question into SQL that reflects the intended business result, rather than merely generating syntactically valid SQL.

## Agreed process

1. **Business Question Interpretation** — understand the question and define the Expected Result.
2. **Data Understanding** — map business concepts to available data and understand each source.
3. **Logical Analysis** — identify logical operations and dependencies using four analytical dimensions.
4. **SQL Strategy & Generation** — select an appropriate SQL implementation and generate the query.
5. **Validation** — assess the query against the business requirement and data semantics.

The first three steps have been conceptually developed. Steps 4 and 5 are not yet fully specified.

## Logical Analysis: four dimensions

- **Granularity** — source, intermediate, and result levels of detail.
- **Filtering** — what is included, on what basis, and what data each condition applies to.
- **Calculations** — values to derive, definitions, levels of calculation, and dependencies.
- **Data Combining** — joining related records, set operations, cardinality, and preserving intended results.

The dimensions are **not sequential stages**. Logical operation order follows dependencies and business meaning.

## Documentation

- [Product Definition v0.1](docs/product-definition-v0.1.md) — agreed product audience, required/optional inputs, explanation-first output, and live conversational behavior.
- [Methodology v0.1](docs/methodology-v0.1.md) — analytical decision framework, examples, dependencies, and unresolved questions.
- [Product Roadmap](docs/roadmap.md) — current development priority, initial prototype scope, planned milestones, and deferred capabilities.

## Principles

- Define the expected result **before** choosing SQL tools.
- Separate business requirements, logical operations, and SQL implementation.
- Prevent fan-out, unintended record loss, and incorrect counting.
- Ask for clarification when a material business definition cannot be inferred reliably.
- Prefer a correct and explainable solution over a superficially elegant query.

## Next planned work

Build a **working, standalone AI chat prototype** implementing the already specified methodology Stages 1–3. Test it hands-on with simple business questions, then iterate based on observed behavior.

SQL strategy and rationale, SQL generation and validation, and finally query decomposition and explanation will be developed in later milestones. Do not complete Stage 4 or simulate the full product in an ordinary chat as a prerequisite for the initial prototype.

See the [Product Roadmap](docs/roadmap.md) for the current checkpoint and development order.
