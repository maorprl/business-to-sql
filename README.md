# Business to SQL

> **תרגול v2.6 בענף זה (טיוטת PR #11):** [נקודת הכניסה ללימוד](docs/sql-decision-framework/learning/README.md) · [פרומפט לפתיחת צ'ט](docs/sql-decision-framework/learning/sql-learning-prompt.md) · [פרוטוקול הפעלה v1.0](docs/sql-decision-framework/learning/practice-execution-protocol-v1.0.md). אין להשתמש במסמכים ההיסטוריים להכוונת התרגול. v2.5 נשארת הגרסה המאושרת ב-main.

> **Current authoritative methodology (2026-12-11):** [SQL Decision Rules v2.5](docs/sql-decision-framework/business-to-sql-decision-rules-v2.5.md) — use its seven decision sections (1–3 initial analysis, 4 calculation entry check, 5 filtering, 6 query structure, 7 ordering/limit; 4–6 linked natural-language decision paths with alternative-aware implementation selection) for business-question analysis, SQL tool selection, and learning. The previous four-stage analysis and product plan below are historical, not an alternative mandatory workflow. See the [documentation index](docs/sql-decision-framework/README.md) and [v2.5 learning prompt](https://github.com/maorprl/business-to-sql/blob/d683275f19d6326a3ee768ece513bb3f07914cbf/docs/sql-decision-framework/learning/sql-learning-prompt.md). BigQuery execution of the validation script remains pending.

An interactive AI-powered SQL advisor for business analysts. Beyond generating SQL, the product explains **why a particular SQL approach was chosen** and **how each part of the resulting query answers the business question**.

## Historical product status

**Incremental product development — initial prototype planned, not yet built.** The conceptual baseline for methodology Stages 1–3 and the core product requirements are documented. No technology stack or software architecture has been selected.

## Goal

Translate a business question into SQL that reflects the intended business result, rather than merely generating syntactically valid SQL.

## Historical process (not the current learning workflow)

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

## Historical planned work

Build a **working, standalone AI chat prototype** implementing the already specified methodology Stages 1–3. Test it hands-on with simple business questions, then iterate based on observed behavior.

SQL strategy and rationale, SQL generation and validation, and finally query decomposition and explanation will be developed in later milestones. Do not complete Stage 4 or simulate the full product in an ordinary chat as a prerequisite for the initial prototype.

See the [Product Roadmap](docs/roadmap.md) for the current checkpoint and development order.
