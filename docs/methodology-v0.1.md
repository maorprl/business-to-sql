# Business to SQL — Methodology v0.1

**Status:** working draft / documented baseline (2026-11-27).

This document preserves the current agreed conceptual methodology, its reasoning, decision questions, examples, and exploratory counterexamples. It does not claim complete coverage of all SQL problems or finalize implementation choices. The sections marked *working* or *open* are not additional approved decisions.

> **Reading rule:** Keep the distinction between the five stages (process), four dimensions (analysis), and dependency rules (ordering). A dimension is not a SQL function and is not a sequential workflow step.

## 1. Scope

The intended capability is to interpret a business question and produce SQL that is logically and semantically aligned with that question. The conceptual process includes interpreting requirements, understanding sources, logical planning, SQL generation, and validation. Actual database execution, presentation dashboards, and software architecture are not part of the currently defined initial scope.

### 1.1 What problem are we solving?

Input: a business question in natural language. Desired output: SQL that answers the intended question *in business terms*. A syntactically valid query that counts the wrong entities, loses relevant records, or changes a denominator is not a success.

The method does not start with SELECT / JOIN / GROUP BY. It starts with a description of the desired answer, then grounds that description in data, then derives a logical solution. SQL is the expression of that solution.

### 1.2 Boundaries agreed for the current specification

| In the present conceptual scope | Not defined for implementation yet |
| --- | --- |
| Clarifying business intent and expected output | A user-interface design |
| Understanding the meaning and structure of sources | A production data connector or execution engine |
| Identifying filters, calculations, granularity and combining | Database-specific optimization |
| Producing a logical plan before SQL | A final SQL dialect or technology stack |
| Checking logical/semantic alignment | Guaranteed correctness on data that was never inspected |

The first version's *initial responsibility* was formulated as translating the business question into logically and business-correct SQL. Validation without execution can detect important problems, but cannot promise full data correctness. Execution, result inspection, and reporting are not currently mandated.

### 1.3 Key vocabulary — use it consistently

| Term | Meaning in this project | What it does **not** mean |
| --- | --- | --- |
| Expected Result | Contract describing the requested answer | A guessed result table with real counts |
| Result Granularity | What one output row represents | Number of rows returned |
| Source Granularity | What one source row represents | Whether a source is sufficiently clean |
| Intermediate Granularity | What one intermediate result row represents | Necessarily a materialized SQL table |
| Logical Operation | Business-meaningful transformation or condition | A specific SQL keyword |
| Dependency | One logical result requires another result/condition to be defined | Mandatory physical execution order |
| Fan-out | One input record matches multiple other records, increasing the joined row count | Always a bug: it becomes a bug when measures or intended rows are distorted |

Use **Granularity (level of detail)** as the name. In explanations, the simplest operational question is: **What does one row represent?** The exact row count is usually unknown until querying data.

### 1.4 Decisions versus hypotheses

- **Recorded baseline:** five stages; four logical dimensions; no fixed execution order among the dimensions; business correctness before command choice.
- **Working operational rules:** how a specific filter, calculation or source join is sequenced based on its dependencies.
- **Open:** formal completeness, SQL strategy, validation criteria, execution-based verification, dialect and architecture.

An observation from an example is not proof that a universal rule holds. A different but equivalent SQL implementation may exist.

## 2. Five process stages

| Stage | Purpose | Output |
| --- | --- | --- |
| 1. Business Question Interpretation | Clarify the requested answer without prematurely assuming a particular schema or query implementation | Expected Result / result contract |
| 2. Data Understanding | Locate and semantically verify the necessary sources, fields, keys, and relationships | Source-to-requirement mapping |
| 3. Logical Analysis | Derive logical operations and their dependencies using four dimensions | Logical Query Plan |
| 4. SQL Strategy & Generation | Choose suitable SQL constructs and express the plan in the applicable dialect | SQL query |
| 5. Validation | Check alignment of the query and its assumptions with the requested result | Validation findings |

Stage 5 can perform logical/static checks without executing the query, but such checks alone cannot guarantee data-level correctness.

### 2.1 Why this sequence exists

Stage 1 specifies the target independently of implementation. Stage 2 asks what evidence the database actually supplies. Stage 3 defines the transformations and their dependencies. Stage 4 selects SQL constructs. Stage 5 checks alignment and identifies faults or missing assumptions.

The order is a **default workflow**, not a claim that analysis is strictly one-way. If a field is unavailable, a term is ambiguous, or a condition cannot be represented, later analysis can force a return to Stages 1 or 2. That does not make the four analytical dimensions sequential.

### 2.2 Stage outputs: a worked miniature

Question: "How many companies were founded each year?"

| Stage | Example of the stage's answer |
| --- | --- |
| 1 | One output row per founding year, with a company count |
| 2 | Identify the source containing company identity and founding year; verify uniqueness and date meaning |
| 3 | Count unique business entities within each year, at yearly result granularity |
| 4 | Choose SQL constructs compatible with the actual source and target dialect |
| 5 | Check that duplicate source rows or missing founding years do not silently violate the contract |

Avoid asking Stage 1 which tables to JOIN. Avoid asking Stage 3 whether a CTE is stylistically preferable. These are different responsibilities.

### 2.3 Process stage versus analytical dimension

- **Stage:** "What question do we answer next in the workflow?"
- **Dimension:** "What aspect of the logical solution must we examine?"
- **Dependency:** "What must be defined first for this specific question?"

For example, filtering a company's total number of rounds requires defining and calculating the total first. Filtering eligible rounds before computing a total is a different business condition. Both use Filtering and Calculations, but in a different logical relationship.

## 3. Stage 1 — Expected Result

Record the business question's meaning, required output fields/measures, what each output row represents (result granularity), inclusion/exclusion rules, and material ambiguities. Do **not** predict the exact number of rows unless the result contract logically determines it.

### 3.1 The consolidated first step

We deliberately combined **understanding the business request** and **defining the Expected Result**. They are not separate phases: defining the result is how we test whether the business question was understood.

The initial step does **not** require committing to source tables, functions, joins, or SQL syntax. This boundary prevents premature solution design.

### 3.2 Result Contract template

| Field | Prompt to answer | Example |
| --- | --- | --- |
| Business intent | What does the requester actually want to know? | Number of qualifying companies by sector |
| Output columns | What information must appear? | sector, company_count |
| Result granularity | What does each result row represent? | One sector |
| Population | Which entities are eligible? | Companies with at least three rounds |
| Measurement meaning | What is counted, summed, compared or selected? | Count of companies, not count of rounds |
| Display instructions | Is ordering, top-N, or a date range requested? | None specified |
| Ambiguities | Which decisions materially change the answer? | Multi-sector companies: each sector or primary only? |

**Not** part of this contract: a predicted number of result rows, except when the business request logically entails a single summary row. "One row per sector" is a useful result definition; "there will be six rows" is an unsupported claim.

### 3.3 The three agreed reference questions at this stage

**Question A: How many companies were founded in each year?**

| Intent | Output | Granularity | Explicit restriction |
| --- | --- | --- | --- |
| Track annual company formation | founding_year; company_count | One year per row | None |

Illustration only (fabricated counts):

| founding_year | company_count |
| --- | ---: |
| 2022 | 120 |
| 2023 | 145 |

**Question B: How many companies in each sector completed at least three funding rounds?**

| Intent | Output | Granularity | Explicit restriction |
| --- | --- | --- | --- |
| Compare sectors by qualifying companies | sector; company_count | One sector per row | Companies with 3+ rounds |

Illustration only: Fintech — 35 companies; Cybersecurity — 42. The wording does not establish whether companies can belong to multiple sectors or how they should be counted. This must be addressed if the underlying model allows multi-membership.

**Question C: For each company with at least one round and at least one news appearance, show both counts.**

| Intent | Output | Granularity | Explicit restriction |
| --- | --- | --- | --- |
| Show funding activity and news appearances | company identifier/name; round_count; news_count | One company per row | At least one round **and** one news appearance |

Illustration only: Company A — 4 rounds, 12 appearances. A company may be represented by an identifier rather than a non-unique name; that choice becomes relevant when grounding sources.

### 3.4 Ambiguity handling

An ambiguity is **material** when two reasonable interpretations produce different populations, metrics, or result structures. Examples:

- "Active company": currently operating, financed in the last year, or not marked closed?
- "Appeared in the news": unique article, company–article association, or every appearance?
- "Total raised": all-time raised or raised in a specific window?
- "Last round": most recent by event date, ingestion time, or a business-defined ordering?

Do not silently resolve material ambiguities just to produce SQL. A minor presentation decision (e.g., aliases) should not block logical planning.

### 3.5 Boundary check

Stage 1 is complete enough to proceed when the intended output, row meaning and material inclusion rules are clear. It is **not** a requirement to know how many rows will match real data. Source-specific ambiguity can emerge in Stage 2 and cause a return to Stage 1.

## 4. Stage 2 — Data Understanding

Identify which data sources can express the required concepts. Determine what each source row represents, meanings and types of columns, keys and cardinalities, data availability, and any assumptions that require business confirmation.

### 4.1 Source questions to answer

| Aspect | What must be known? | Why it matters |
| --- | --- | --- |
| Source identity | Which sources represent companies, rounds, news and memberships? | Business concepts must map to data |
| Row meaning | One row per company, round, article, company–article link, etc.? | Counts and joins can otherwise be wrong |
| Business keys | Which column(s) identify an entity or event? | Distinctness and deduplication |
| Relationships | Which keys join sources and with what cardinality? | Inclusion and fan-out |
| Field meaning | Event date versus ingestion date; sector versus primary sector | Semantic correctness |
| Coverage/quality | Null keys, missing entities, duplicate associations, date coverage | Whether a reliable answer is possible |
| Availability | Is required detail even stored? | Finer-level results cannot be invented |

### 4.2 Example conceptual source model — not a claim about actual FDB schema

| Source | One source row represents | Potential key |
| --- | --- | --- |
| Companies | A company | company_id |
| FundingRounds | A financing event/round | round_id |
| NewsArticles | A news article | article_id |
| CompanyNews | A company–article association | company_id + article_id, *if unique* |
| CompanySectors | A company–sector association | company_id + sector_id, *if unique* |

These are **illustrative assumptions**, not verified names, columns, or uniqueness constraints in a real database. Notice that counting CompanyNews rows is not necessarily identical to counting distinct news articles.

### 4.3 Cardinality is an observed or declared data property

A relationship described in business language as one-to-many may contain duplicated keys or missing foreign-key matches in actual data. The method should distinguish:

- **Expected cardinality:** what the schema/business model says.
- **Observed cardinality:** what profiling or constraints confirm.
- **Required semantic behavior:** whether unmatched entities are included, excluded or flagged.

The SQL strategy may use multiple implementation patterns. This stage records facts and unresolved assumptions; it does not choose INNER JOIN or LEFT JOIN by default.

### 4.4 Handoff to logical analysis

A useful handoff includes: the result contract, candidate source paths, row meanings, keys/cardinality, relevant quality caveats, and unresolved data/semantic assumptions. When the schema is not available, do not pretend that a particular relationship is proven.

## 5. Stage 3 — Four logical analysis dimensions

### 5.1 Granularity

**Core question:** Does the level of detail of the intended output differ from that of the available source data?

Recognize: same granularity; coarser result; finer result (only if the necessary detail exists); and coordination among multiple source/intermediate granularities. Identify the granularity at which each measure or operation must be defined, not just the final result granularity.

**Decision questions:**

1. What is the result granularity?
2. What is the granularity of each relevant data source?
3. Is a change of granularity or coordination between sources necessary?

Granularity alone does not select the operation: counting rows, selecting the latest record, and deduplicating are different logical tasks.

#### 5.1.1 Common situations

| Situation | Source row | Result row | What must be reasoned about? |
| --- | --- | --- | --- |
| Same detail | One company | One company | Selecting/enriching without unwanted duplication |
| Coarser detail | One funding round | One company | How events are summarized or selected |
| Finer detail | One order | One order item | Whether item-level data actually exists |
| Multiple grains | Round + article association | One company | Independent measures and a safe combining strategy |
| Non-simple grouping | Company–sector membership | One sector | Multi-membership and business counting rule |

A previous working classification mentioned "non-hierarchical" comparisons. The final four-category working table uses "multiple grains" to foreground coordination of sources. These labels should not be read as a mathematically exhaustive taxonomy; the decision questions matter more than the label.

#### 5.1.2 Same target granularity, different operations

Suppose the source contains several rows per company and the result needs one row per company:

1. "How many rounds did each company complete?" — summarize events.
2. "What was each company's **latest** round?" — select a particular event and its associated fields.
3. "Show each company only once" — identify and remove duplicate representations, if they truly are duplicates.

All three target company-level rows; none can be solved merely by noticing "coarser granularity". The business requirement determines the operation. The first is an aggregation, the second an ordered selection, and the third an identity/deduplication question.

#### 5.1.3 Intermediate granularity

Question B requires a company-level intermediate answer ("how many rounds does this company have?") even though the final output is sector-level. Question C requires two company-level intermediate answers before safe combination.

An **intermediate** granularity is a property of the logical calculation, not proof that a separate materialized table or CTE is necessary.

#### 5.1.4 Limits and checks

- A higher-detail output cannot be reconstructed if the available source has only summary values and no linked detail.
- Combining data may multiply rows without changing the business entities; row multiplication alone is not always an error, but it affects naive aggregation.
- Never infer exact result cardinality solely from the granularity label; missing values, eligibility rules, and source coverage matter.
- Test: Can we describe each intermediate and output row without mentioning SQL syntax?

### 5.2 Filtering

**Core question:** Does the business question restrict the population or the data used in a calculation?

Distinguish filtering result entities from restricting input records to a calculation. Conditions can depend on direct attributes, computed results, relative comparisons, existence/nonexistence of related records, or order/rank (including selection within groups).

**Decision questions:**

1. Is filtering required?
2. What is restricted: the result population, calculation inputs, or both?
3. On what basis is inclusion decided, and to which dataset/scope does each condition apply?

Do not choose `WHERE`, `HAVING`, or `EXISTS` at this stage.

#### 5.2.1 First distinction: what is constrained?

| Target of filtering | Business question | Important consequence |
| --- | --- | --- |
| Result population | Show only companies founded after 2020 | Excludes non-eligible companies |
| Calculation inputs | Count only rounds completed after 2020 **for each company** | Does not necessarily remove companies with zero such rounds |
| Both | Show companies founded after 2020 and count their 2025 rounds | Two conditions acting at different scopes |

The same phrase "after 2020" can have different consequences depending on what it modifies.

#### 5.2.2 Condition categories

| Decision basis | Example | Logical requirement |
| --- | --- | --- |
| Direct attribute | Founded after 2020 | Compare an entity's attribute |
| Computed value | At least 3 rounds per company | Define the relevant measure before evaluating eligibility |
| Related existence | Company appeared in at least one article | Test presence of a qualifying related entity |
| Related absence | Company has no rounds | Establish absence, including companies with no matching rows |
| Relative comparison | Raised more than the sector average | Define comparison set and reference metric |
| Ordering/rank | Most recent round per company; top five companies | Define ordering/partition and eligibility boundaries |

These are **logical condition types**, not a one-to-one mapping to WHERE / HAVING / EXISTS / QUALIFY.

#### 5.2.3 A counterexample: similar language, different calculations

Toy data: Company X has one round in 2023, one in 2024, and one in 2025.

**Question A:** "Companies with at least three rounds **in total**, at least one of them in 2025." Company X qualifies (total = 3; 2025 count = 1).

**Question B:** "Companies with at least three rounds **in 2025**." Company X does not qualify (2025 count = 1).

Filtering all rounds to 2025 *before* calculating the total changes the answer to A. Calculating a lifetime total and using it for B changes that answer too. The correct plan must state the **scope of every condition**.

#### 5.2.4 Existence and nonexistence

"Companies with no rounds in 2025" does **not** mean "companies with no rows after a generic join filter" and does not imply "companies with no rounds at all." It includes companies with only older rounds and companies with no rounds, provided they belong to the base population.

We should describe the desired set first and only later decide whether an anti-join, NOT EXISTS, or another construct expresses it most clearly.

#### 5.2.5 Selection by rank/order

"Top 5 companies by total raised" needs at least: metric definition, comparison population, ordering direction, top-N boundary, and a decision on ties when relevant. "Top 1 company **within each sector**" has a different comparison partition from "top 1 company overall".

The sort order of the **displayed output** belongs in the result contract. Ordering as a **basis for selecting qualifying rows** belongs to filtering, and the ordered metric may be calculated in Calculations.

#### 5.2.6 Filtering handoff

For each condition record:

- What entities, input events, or derived results does it restrict?
- What quantity/attribute/relation decides eligibility?
- What data range or comparison set does it refer to?
- Must another value be calculated first?
- Would moving this condition before/after another operation change meaning?

### 5.3 Calculations

**Core question:** Which values must be derived from the available data, and how are they defined?

A query may retrieve existing values, compute values, or combine both. Derived values can be used only in filtering and may not appear in the output.

Types identified so far: row-level expressions; aggregations; cross-row or cross-group calculations (ranking, time comparisons, sequences); composite calculations dependent on earlier results.

**Decision questions:**

1. Which values must be calculated, including hidden filtering measures?
2. What is the exact definition of each calculation (distinctness, denominator, treatment of nulls when relevant)?
3. At what granularity is each calculation performed?
4. Does it depend on another calculation?

#### 5.3.1 Retrieval, calculation and mixed outputs

| Category | Example | Qualification |
| --- | --- | --- |
| Retrieval | Show company name and founding year | Only if these values are directly available in the relevant source |
| Calculation | How many companies are there? | Count a business-defined entity, not arbitrary rows |
| Mixed | Company name + number of rounds | Existing attribute together with a derived measure |

This first split is a classification of **displayed values**, but calculations can also be hidden inside filtering (e.g., "at least three rounds") or ranking. Therefore it cannot classify a whole query on its own.

#### 5.3.2 Calculation families with boundaries

| Family | What depends on what? | Typical example |
| --- | --- | --- |
| Row-level | Values in the same logical record | Age of a company |
| Aggregation | A set of records contributing to one measure | Number or sum of rounds per company |
| Cross-row / cross-group | Other records, ordered positions, or comparison groups | Rank, prior-year comparison, consecutive periods |
| Composite | One or more previously defined results | Percentage of eligible companies |

"Aggregation" includes total and grouped aggregation. It is not necessary to make global and group aggregation separate high-level dimensions: they are applications of the same operation with different grouping granularity.

#### 5.3.3 Example: two different calculation levels

Question B: "How many companies in each sector completed at least three funding rounds?"

- **Measure 1:** number of rounds for each company. Intermediate granularity = company.
- **Condition:** retain companies for which Measure 1 is at least three.
- **Measure 2:** count qualifying companies per sector. Final granularity = sector.

The two counts are not interchangeable. Counting rounds per sector directly does not answer how many **companies** passed the threshold.

#### 5.3.4 Example: percentage of total

"What proportion of each company's funding is represented by each of its rounds?"

- Numerator: amount for the current round.
- Denominator: total funding for the **same company**, over the defined eligible rounds.
- Output: one row per round (if that is the requested result).
- Dependency: the company's total must be logically defined before dividing the per-round amount by it.
- Risks: zero denominator, null amount, duplicate round representations, different date eligibility for numerator versus denominator.

This can be implemented with various SQL patterns. A Window Function is often useful, but the methodology must not assume the function from the question alone.

#### 5.3.5 Example: "last round" is not just MAX(date)

If two funding rounds for the same company share the maximum date, a maximum date alone does not identify one unique record. Returning the associated amount or investor requires deciding how ties are treated. If the question means "all latest-date rounds", multiple rows may be correct; if it means exactly one, a tie-breaker or clarification is needed.

#### 5.3.6 Cross-row examples

- **Growth year over year:** revenue this year compared with revenue for the preceding year, and a defined rule when prior-year revenue is absent or zero.
- **Consecutive months:** three distinct adjacent calendar months with qualifying events, not merely three events or three distinct months.
- **Ranking:** rank companies within an explicitly defined comparison group, then optionally apply a ranking-based filter.

These need more than a generic SUM or COUNT instruction.

#### 5.3.7 Calculation specification checklist

For each measure: identify business entity; source records; eligible inputs; distinctness; unit/currency if relevant; treatment of nulls/zero; grouping/comparison granularity; dependence on other measures; and whether it appears in output or only determines inclusion. Some of these remain undecidable until source semantics are known.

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

#### 5.4.1 Relationships branch: cardinality

| Relationship | Illustration | Planning risk |
| --- | --- | --- |
| 1:1 | Company to a unique profile | Duplicated "profile" rows violate the assumption |
| 1:N | Company to funding rounds | A company row repeats for each matched round |
| N:M | Companies to investors via an association | Counts of either side may be multiplied |
| Recursive | Employee to manager, traversed repeatedly | Unknown hierarchy depth; cycles and termination |

Cardinality is about the actual join keys and records, not a blanket fact about the table names. A business relationship can have a valid junction table, or duplicate junction rows that must be interpreted separately.

#### 5.4.2 What is the relationship *for*?

| Logical purpose | Example | What is needed |
| --- | --- | --- |
| Enrichment | Show company name with sector name | Transfer related attributes without unwanted duplication |
| Existence | Show companies with any news coverage | Test whether at least one qualifying association exists |
| Absence | Show companies that never raised | Preserve base companies with no matching round |
| Related calculation | Count news appearances for each company | Derive measure from linked records |
| Hierarchical traversal | All direct and indirect reports | Follow repeated parent-child relationships |

An existence test should not accidentally introduce extra rows into a one-row-per-company result. A left-preserving intention should not be silently turned into a matched-only population.

#### 5.4.3 Why fan-out matters: concrete toy example

Company A has exactly 2 rounds and 3 distinct article associations.

| round_id | article_id |
| --- | --- |
| R1 | N1 |
| R1 | N2 |
| R1 | N3 |
| R2 | N1 |
| R2 | N2 |
| R2 | N3 |

A direct combination of the two child lists produces 6 joined rows. COUNT(round_id) and COUNT(article_id) over these joined rows would each return 6 — not the correct **2 rounds** and **3 articles**. The danger is not the number 6 itself but computing measures over a result with incompatible multiplicity.

A safe logical plan can define each count independently at company level, then combine the company-level measures. Other SQL realizations may be correct too if they preserve identity and meaning; **pre-aggregate before JOIN is a reliable pattern in this case, not a universal law**.

#### 5.4.4 Set operations branch

Relationships align values **side-by-side** based on predicates/keys. Set operations combine, intersect, or subtract result **sets**.

| Operation | Business question | Additional decision |
| --- | --- | --- |
| Union | Customers from CRM A **or** CRM B | All rows or unique customers? |
| Intersection | Customers present in both CRMs | How is business identity matched? |
| Difference | Customers in A but not B | Is absence tested on normalized identity? |

SQL UNION distinctness is about equality of selected rows; business deduplication may require company/customer identifiers or entity-resolution rules. If CRM A labels a customer differently from CRM B, removing exact duplicate rows does not reliably unify business identities.

Set operations became a separate branch under the wider dimension **Data Combining**, replacing the former narrower heading Relationships. This is a targeted correction, not a fifth dimension.

#### 5.4.5 Hierarchies and recursive relations

"All employees reporting to manager M directly or indirectly" requires traversal through an unknown number of relationship levels. A simple 1:N description is insufficient. The logical plan should express reachability, termination, and the desired treatment of cycles/duplicate paths if the data model permits them.

#### 5.4.6 Combining handoff

Record whether combining is needed; whether it is a relationship or set operation; the keys and multiplicity; the relationship's role; unmatched-row inclusion rules; duplicate identity; intermediate granularity; and the risks to measure correctness.

## 6. Dependencies within Logical Analysis

The four dimensions are **not** run as a fixed sequence. Identify requirements, describe each through the relevant dimensions, establish logical dependencies, and build a plan constrained by those dependencies.

Working safeguards from edge-case analysis:

1. Define the dataset/scope to which each filter applies. A filter on calculation inputs and a filter on computed results are not interchangeable.
2. Define every calculation's inputs, granularity, and dependencies.
3. For rankings and sequences, define ordering, comparison/partition group, and tie-handling where relevant.
4. Combining must preserve intended entity identity, measure semantics, and inclusion of relevant records.
5. Verify the logical plan against the Expected Result; return for clarification if assumptions are unresolved.

Dependencies express **logical necessity**, not an imposed physical database execution order. In particular, "always aggregate before JOIN" and "always filter before aggregation" are incorrect universal rules.

### 6.1 A procedure *inside* Logical Analysis (not extra global stages)

1. Extract requested values and conditions from the result contract, including measures only needed to filter.
2. Analyze each requirement with whichever of the four dimensions apply.
3. Identify dependencies: which values, memberships, or comparisons must be defined before others make sense.
4. Construct a logical plan that respects those dependencies and guards against distorted identity/counts.
5. Check the plan against the contract; return to business interpretation or source understanding if needed.

We rejected a fixed order "Granularity → Filtering → Calculations → Combining": these are **lenses**, not a mandatory pipeline.

### 6.2 Rules tested with counterexamples

| Scenario | Necessary logical dependency | Wrong simplification |
| --- | --- | --- |
| At least 3 lifetime rounds, with some 2025 activity | Define lifetime count **and** 2025 existence, then combine conditions | Filter all rounds to 2025 before lifetime counting |
| At least 3 rounds **in 2025** | Restrict eligible rounds to 2025 **before** the relevant count | Count all years, then filter companies |
| Last round over $5m | Select latest round, then inspect that round's amount | Restrict to rounds above $5m, then select latest qualifying round |
| Highest funded company per sector | Compute metric and rank **within sector** | Global rank, then allocate to sectors |
| Two child metrics per company | Preserve separate measure definitions and multiplicity | Count naive rows after a many-to-many join |
| No 2025 rounds | Establish absence of a **2025** match for each base company | Apply a filter that drops base companies with no match |
| Three consecutive months | Determine distinct ordered calendar periods and adjacency | Count any three distinct months |
| Customers from two CRMs | Define entity identity before business-level deduplication | Assume exact row deduplication gives one row per customer |

These are reasoning checks using small illustrative datasets. They are **not** equivalent to systematic validation against a real database.

### 6.3 Dependency versus SQL execution order

A logical dependency says that the meaning of a value or condition depends on another value. It does not require creating separate physical tables, separate SQL statements, or running operators in that exact physical order. Optimizers can rewrite execution plans, and several equivalent SQL patterns may implement the same business plan.

The design artifact should therefore represent **logical operations and dependencies**, not overconstrain the SQL generator.

### 6.4 When analysis stops

- **Proceed:** all material definitions are sufficiently clear to construct a plan.
- **Alternative plans:** multiple semantically correct approaches exist; preserve the same result contract and defer their SQL expression to Stage 4.
- **Clarification required:** source meaning, business population, entity identity, or a necessary tie rule remains unresolved.

Do not insert a fabricated key, date definition, or business rule merely to make a query possible.

### 6.5 What a Logical Query Plan can contain (illustrative, not a finalized schema)

| Item | Example for reference question B |
| --- | --- |
| Target | Count qualifying companies per sector |
| Measure M1 | Number of qualifying funding rounds per company |
| Condition C1 | M1 at least 3 |
| Mapping R1 | Company to sector membership |
| Measure M2 | Count qualifying companies per sector |
| Dependencies | M1 → C1 → M2; R1 supplies grouping membership |
| Invariants | Count companies, not funding events; handle multi-sector membership consistently |
| Open assumption | Whether every sector or only primary sector should be used |

This is a **working illustration** of the artifact, not an approved machine-readable data structure.

## 7. Three reference questions

### A. How many companies were founded in each year?

Expected result: one row per founding year, with year and count of companies. Logical need: count distinct business entities at the defined yearly level, respecting the actual source's company identity.

### B. How many companies in each sector completed at least three funding rounds?

Expected result: one row per sector with a count of qualifying companies. Logical need: calculate the count of rounds at company level; determine which companies qualify; associate them with sectors; count companies per sector. Clarify multi-sector membership (all sectors or a primary sector) when it materially affects the answer.

### C. For each company with at least one funding round and one news appearance, show both counts.

Expected result: one row per qualifying company. Logical need: independently define both counts at company level, combine while guarding against many-to-many multiplication, and retain only qualifying companies. The exact SQL implementation is not yet selected.

### 7.1 Question A — full reasoning trace

**Business question:** How many companies were founded in each year?

**Result contract:** One row per founding year, with company_count. Do not state the number of years before seeing data.

**Source assumptions to verify:** Company ID identifies a company; founded_year or a founding date exists; one company could appear in multiple source rows; null years may require an explicit output policy.

**Dimension trace:**

| Dimension | Relevant conclusion |
| --- | --- |
| Granularity | Company-level entities summarized to a year |
| Filtering | No business exclusion explicitly requested; missing-year treatment is unresolved if present |
| Calculations | Count companies per year, not arbitrary physical rows |
| Data Combining | Not logically required if all information is in one reliable company source |

**Logical plan:** identify eligible companies and their founding year → count uniquely identified companies in each year → return one row for each represented year.

**Quality trap:** duplicated company rows cause COUNT(*) to overstate a company count. DISTINCT is not a substitute for first deciding which company identifier is valid.

### 7.2 Question B — full reasoning trace

**Business question:** How many companies in each sector completed at least three funding rounds?

**Result contract:** One row per sector, showing count of companies satisfying a per-company condition.

**Source assumptions:** Funding event identity is defined; "round" has a known meaning; sector association exists; the treatment of multiple sectors is known.

| Dimension | Relevant conclusion |
| --- | --- |
| Granularity | Funding round → company (intermediate) → sector (result) |
| Filtering | Threshold applies to a computed company-level count |
| Calculations | First number of rounds per company; then number of qualifying companies per sector |
| Data Combining | Need company–sector association; guard against duplicate memberships |

**Logical plan:** derive each company's round count → retain those with count ≥ 3 → associate qualifying companies with intended sector(s) → count companies in each sector.

**Critical counterexample:** Sector Z has one company with four rounds. The answer is **one qualifying company**, not four. Summing rounds at sector level without first testing companies misinterprets the metric.

**Material ambiguity:** A company belongs to two sectors. Should the company count in both? The business question alone does not settle this universally. Document/clarify rather than assume.

### 7.3 Question C — full reasoning trace

**Business question:** For each company with at least one round and at least one news appearance, show its funding round count and news appearance count.

**Result contract:** One row per qualifying company. At least one event of each type; both counts shown.

**Source assumptions:** A funding round has a stable ID; a news appearance may be a distinct article or an association; a company identifier reliably links sources.

| Dimension | Relevant conclusion |
| --- | --- |
| Granularity | Two child-level sources, each reduced or represented at company level |
| Filtering | Both related counts must be positive |
| Calculations | Separate definitions of number of rounds and news appearances |
| Data Combining | Multiple 1:N relationships create fan-out risk; preserve the base company identity |

**Logical plan:** derive company-level round count and company-level news count with appropriate identity rules → safely combine them at company level → require both counts positive → return exactly the requested measures and identity.

**Toy truth:** Two rounds plus three distinct news associations must yield round_count = 2 and news_count = 3, not 6 and 6.

**Important nuance:** The illustration does not assert that a specific preaggregation or SQL JOIN is the only correct solution. It asserts that the values must be protected against multiplicity changes.

### 7.4 Why these three examples are complementary

A tests basic aggregation to an output level. B tests a calculated filter at an intermediate level followed by a different output aggregation. C tests independent calculations over multiple relationships and a multiplicity hazard. They cover important patterns but not all temporal, ordering, recursive, or set-based operations.

## 8. Stress-test findings

Initial probes covered selecting latest records, top-N rankings, consecutive time periods, absent related records, set unions/deduplication, hierarchical traversal, and periods with zero activity. These motivated **targeted clarifications** to the four dimensions, not a fifth dimension. This was an exploratory check, not proof of exhaustive coverage.

### 8.1 Exploratory coverage table

| Edge question | Why it matters | Dimension(s) stressed | Finding |
| --- | --- | --- | --- |
| Which companies never raised? | Missing related records | Filtering + Data Combining | Covered: nonexistence must preserve base entities |
| What portion of company funding came from each round? | Denominator at a different level | Calculations + Granularity | Covered: separate numerator and denominator levels |
| What was the latest round and its amount? | Select associated fields from ordered record | Filtering + Calculations | Clarified ordering and ties |
| What are the five companies with highest total raised? | Ranking after deriving a measure | Calculations + Filtering | Clarified global top-N and ties |
| Which company raised most in *each* sector? | Partition-specific comparison | Calculations + Filtering + Combining | Clarified comparison group |
| Which companies raised in 3 consecutive months? | Sequence versus total count | Calculations | Clarified adjacency over ordered months |
| Merge customer lists from two CRMs | Combining compatible sets, not joining related rows | Data Combining | Added set-operations branch |
| All direct/indirect reports of a manager | Hierarchical repeated traversal | Data Combining | Clarified recursive relationships |
| Transactions by month including empty months | Missing periods in source | Granularity + Data Combining | Possible if period universe/calendar is available |
| No rounds in 2025 | Absence constrained by a time period | Filtering + Combining | Clarified scoped nonexistence |

### 8.2 Edge cases that remain *open to deeper tests*

These are candidates for future coverage testing, not decisions to add new dimensions:

- Nulls and unknown/three-valued conditions.
- Multiple dates per entity (event, valid-from, publication, ingestion).
- Slowly changing business attributes and historical sector membership.
- Money in different currencies and inconsistent units.
- Multiple valid paths between the same entities, with different business meanings.
- Correlated conditions across entities, intervals, and overlapping time windows.
- Ties and deterministic row selection, including equal timestamps.
- Duplicate physical records versus genuinely distinct business events.
- Missing calendar periods or entities with zero activity.
- Complex nested existence/absence logic.
- Aggregations over non-additive measures (rates, ratios, distinct counts).

### 8.3 What the test demonstrated — and what it did not

It demonstrated that the identified scenarios can be **described** using Granularity, Filtering, Calculations and Data Combining with targeted clarifications. It did not prove the taxonomy is complete, that every ambiguous business question is resolvable, or that any SQL generator will automatically produce a correct query. A future test suite should define each test's input records, expected output and pass/fail assertions.

## 9. Open decisions

- Fully specify Stage 4 (SQL Strategy & Generation), including distinctions between semantic correctness and coding preferences.
- Fully specify Stage 5 (Validation) and its acceptance criteria.
- Establish a larger adversarial test set for ambiguities, nulls, duplicates, time boundaries, and fan-out.
- Choose SQL dialect(s), supported metadata mechanisms, and product architecture **later**, after the conceptual model is sufficiently stable.

### 9.1 Stage 4 — SQL Strategy & Generation (next work)

Questions to resolve, **not yet declared as selection rules**:

| Decision family | Examples of alternative implementations | What must be preserved |
| --- | --- | --- |
| Filtering related entities | EXISTS; JOIN with appropriate cardinality handling | Correct population and multiplicity |
| Conditions on grouped metrics | HAVING; derived table/CTE then filter | Correct measurement scope |
| Computation over groups | GROUP BY; window calculation | Intended result granularity |
| Finding latest record | Ranking; ordered selection; related subquery | Correct record and tie behavior |
| Organizing complex query | CTE; subquery; staged expressions | Semantic equivalence and clarity |
| Multiple metric sources | Independent aggregation; other semantics-preserving plans | No fan-out distortion |
| Set-based combining | UNION / INTERSECT / EXCEPT or equivalents | Matching and duplicate rules |

One-to-one mappings like "exists question → always EXISTS" or "grouped answer → always GROUP BY" should be treated as potential oversimplifications, not adopted automatically.

### 9.2 Stage 5 — Validation (not fully specified)

At least three distinct kinds of checks will need a specification:

1. **Contract consistency:** expected columns, meaning of each row, eligibility and defined measures.
2. **Logical/schema consistency:** valid source paths, keys/cardinality assumptions, distinctness, null handling, ties, and fan-out.
3. **Data-grounded checks** (if execution is later added): known toy fixtures, sanity checks, reconciliation against independent totals, and actual-result review.

A query that parses or executes is not necessarily a correct business answer. Conversely, a static plan review without data cannot establish every actual-data property.

### 9.3 Decision record

| Decision | Current standing | Rationale |
| --- | --- | --- |
| Project name business-to-sql | Agreed | Describes business question → SQL |
| Five process stages | Agreed conceptual structure | Separates requirements, grounding, planning, expression, and checking |
| Stage 1: combine intent and expected result | Agreed | Avoids artificial split |
| Don't predict output row count | Agreed | Count depends on data; define row meaning instead |
| Four logical dimensions | Current working baseline | Sufficient for exploratory cases, not a completeness proof |
| Rename Relationships → Data Combining | Adopted in baseline | Set operations are not relationship joins |
| No fixed order among dimensions | Agreed | Specific logical dependencies determine order |
| Preserve intermediate calculation levels | Agreed principle | Correct group-level conditions and multi-source measures require it |
| SQL constructs chosen after logical plan | Agreed | Avoids mistaking syntax selection for business reasoning |
| Exact SQL mapping rules | Open | Stage 4 not yet developed |
| Full validation criteria | Open | Stage 5 not yet developed |
| Runtime execution and technology stack | Outside current specification | Avoid premature architecture |

### 9.4 Suggested next checkpoint

Do **not** rewrite Stages 1–3 merely because Stage 4 begins. Take a small set of logical plans with clearly defined contracts; compare possible SQL implementations; record correctness conditions separately from style, readability and performance choices. Update this file by justified deltas and keep a record of what was changed.

## 10. Change policy

Maintain a documented baseline. Revise only where a concrete counterexample or decision justifies the change; preserve prior definitions and distinguish agreed decisions from open questions.
