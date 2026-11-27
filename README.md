# Business to SQL

An AI-assisted system for translating natural-language business questions into logically and semantically correct SQL queries.

## Current status

**Conceptual specification — in progress.** This repository starts with methodology documentation only. No technology stack or software architecture has been selected.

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

- [Methodology v0.1](docs/methodology-v0.1.md) — decisions made so far, example cases, and unresolved questions.

## Principles

- Define the expected result **before** choosing SQL tools.
- Separate business requirements, logical operations, and SQL implementation.
- Prevent fan-out, unintended record loss, and incorrect counting.
- Ask for clarification when a material business definition cannot be inferred reliably.
- Prefer a correct and explainable solution over a superficially elegant query.

## Next planned work

Specify **SQL Strategy & Generation**, distinguishing decisions necessary for correctness from implementation choices (for example, `EXISTS` versus `JOIN`, or CTE versus subquery).
