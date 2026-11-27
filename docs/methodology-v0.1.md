# Business to SQL — Methodology v0.1

**Status:** working draft / documented baseline (2026-11-27).

This document records the current agreed conceptual methodology. It does not claim complete coverage of all SQL problems or finalize implementation choices.

## 1. Scope

The intended capability is to interpret a business question and produce SQL that is logically and semantically aligned with that question. The conceptual process includes interpreting requirements, understanding sources, logical planning, SQL generation, and validation. Actual database execution, presentation dashboards, and software architecture are not part of the currently defined initial scope.

## 2. Five process stages

| Stage | Purpose | Output |
| --- | --- | --- |
| 1. Business Question Interpretation | Clarify the requested answer without prematurely assuming a particular schema or query implementation | Expected Result / result contract |
| 2. Data Understanding | Locate and semantically verify the necessary sources, fields, keys, and relationships | Source-to-requirement mapping |
| 3. Logical Analysis | Derive logical operations and their dependencies using four dimensions | Logical Query Plan |
| 4. SQL Strategy & Generation | Choose suitable SQL constructs and express the plan in the applicable dialect | SQL query |
| 5. Validation | Check alignment of the query and its assumptions with the requested result | Validation findings |

Stage 5 can perform logical/static checks without executing the query, but such checks alone cannot guarantee data-level correctness.

## 3. Stage 1 — Expected Result

Record the business question's meaning, required output fields/measures, what each output row represents (result granularity), inclusion/exclusion rules, and material ambiguities. Do **not** predict the exact number of rows unless the result contract logically determines it.

## 4. Stage 2 — Data Understanding

Identify which data sources can express the required concepts. Determine what each source row represents, meanings and types of columns, keys and cardinalities, data availability, and any assumptions that require business confirmation.

## 5. Stage 3 — Four logical analysis dimensions

### 5.1 Granularity

**Core question:** Does the level of detail of the intended output differ from that of the available source data?

Recognize: same granularity; coarser result; finer result (only if the necessary detail exists); and coordination among multiple source/intermediate granularities. Identify the granularity at which each measure or operation must be defined, not just the final result granularity.

**Decision questions:**

1. What is the result granularity?
2. What is the granularity of each relevant data source?
3. Is a change of granularity or coordination between sources necessary?

Granularity alone does not select the operation: counting rows, selecting the latest record, and deduplicating are different logical tasks.

### 5.2 Filtering

**Core question:** Does the business question restrict the population or the data used in a calculation?

Distinguish filtering result entities from restricting input records to a calculation. Conditions can depend on direct attributes, computed results, relative comparisons, existence/nonexistence of related records, or order/rank (including selection within groups).

**Decision questions:**

1. Is filtering required?
2. What is restricted: the result population, calculation inputs, or both?
3. On what basis is inclusion decided, and to which dataset/scope does each condition apply?

Do not choose `WHERE`, `HAVING`, or `EXISTS` at this stage.

### 5.3 Calculations

**Core question:** Which values must be derived from the available data, and how are they defined?

A query may retrieve existing values, compute values, or combine both. Derived values can be used only in filtering and may not appear in the output.

Types identified so far: row-level expressions; aggregations; cross-row or cross-group calculations (ranking, time comparisons, sequences); composite calculations dependent on earlier results.

**Decision questions:**

1. Which values must be calculated, including hidden filtering measures?
2. What is the exact definition of each calculation (distinctness, denominator, treatment of nulls when relevant)?
3. At what granularity is each calculation performed?
4. Does it depend on another calculation?

### 5.4 Data Combining

**Core question:** Is it necessary to combine data, and if so, by what logic without changing the business meaning?

Two branches:

- **Relationships:** one-to-one, one-to-many, many-to-many, and hierarchical/recursive links; roles such as enriching rows, computing from related records, testing existence/absence; risks such as fan-out and unintended row loss.
- **Set operations:** union, intersection, and difference between compatible sets of results; decide whether duplicate records are retained or removed and how business identity is defined.

**Decision questions:**

1. Must data be combined?
2. Is this by record relationship or by a set operation?
3. For relationships: cardinality, role, and need for hierarchical traversal?
4. Can combining change granularity, replicate rows, or exclude needed rows?
5. For set operations: union, intersection, or difference; and duplicate semantics?

## 6. Dependencies within Logical Analysis

The four dimensions are **not** run as a fixed sequence. Identify requirements, describe each through the relevant dimensions, establish logical dependencies, and build a plan constrained by those dependencies.

Working safeguards from edge-case analysis:

1. Define the dataset/scope to which each filter applies. A filter on calculation inputs and a filter on computed results are not interchangeable.
2. Define every calculation's inputs, granularity, and dependencies.
3. For rankings and sequences, define ordering, comparison/partition group, and tie-handling where relevant.
4. Combining must preserve intended entity identity, measure semantics, and inclusion of relevant records.
5. Verify the logical plan against the Expected Result; return for clarification if assumptions are unresolved.

Dependencies express **logical necessity**, not an imposed physical database execution order. In particular, "always aggregate before JOIN" and "always filter before aggregation" are incorrect universal rules.

## 7. Three reference questions

### A. How many companies were founded in each year?

Expected result: one row per founding year, with year and count of companies. Logical need: count distinct business entities at the defined yearly level, respecting the actual source's company identity.

### B. How many companies in each sector completed at least three funding rounds?

Expected result: one row per sector with a count of qualifying companies. Logical need: calculate the count of rounds at company level; determine which companies qualify; associate them with sectors; count companies per sector. Clarify multi-sector membership (all sectors or a primary sector) when it materially affects the answer.

### C. For each company with at least one funding round and one news appearance, show both counts.

Expected result: one row per qualifying company. Logical need: independently define both counts at company level, combine while guarding against many-to-many multiplication, and retain only qualifying companies. The exact SQL implementation is not yet selected.

## 8. Stress-test findings

Initial probes covered selecting latest records, top-N rankings, consecutive time periods, absent related records, set unions/deduplication, hierarchical traversal, and periods with zero activity. These motivated **targeted clarifications** to the four dimensions, not a fifth dimension. This was an exploratory check, not proof of exhaustive coverage.

## 9. Open decisions

- Fully specify Stage 4 (SQL Strategy & Generation), including distinctions between semantic correctness and coding preferences.
- Fully specify Stage 5 (Validation) and its acceptance criteria.
- Establish a larger adversarial test set for ambiguities, nulls, duplicates, time boundaries, and fan-out.
- Choose SQL dialect(s), supported metadata mechanisms, and product architecture **later**, after the conceptual model is sufficiently stable.

## 10. Change policy

Maintain a documented baseline. Revise only where a concrete counterexample or decision justifies the change; preserve prior definitions and distinguish agreed decisions from open questions.
