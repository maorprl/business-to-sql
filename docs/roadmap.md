# Product Roadmap — Business to SQL

**Last updated:** 2026-11-27  
**Current priority:** Build and experiment with a working, standalone AI chat prototype using the methodology already specified (Stages 1–3).

This roadmap defines the order of product development and experimentation. It does not replace the five-stage analytical methodology or the product definition.

## 1. Working approach

Develop the product and methodology incrementally. Do not wait until every methodological stage has been specified before testing the product. Use hands-on experience with the actual product to identify gaps and improve the methodology.

The first experiment is a **working AI-powered product**, not a role-play in an ordinary ChatGPT conversation, a static mockup, or a simulation of a feature that has not yet been specified.

## 2. Roadmap

| Milestone | Objective | Status |
| --- | --- | --- |
| 1. Working chat prototype | Establish a standalone, interactive AI advisor that accepts business questions | **Next — not started** |
| 2. Implement methodology Stages 1–3 | Apply business question interpretation, data understanding, and logical analysis inside the prototype | Planned; methodology baseline exists |
| 3. Hands-on product testing | Use simple business questions in the actual prototype to examine analysis quality, explanations, and conversational behavior | Planned |
| 4. Iterate based on feedback | Correct concrete product or methodological problems identified through testing; retain decisions that work | Planned |
| 5. SQL strategy and rationale | Specify and implement how the logical plan leads to a choice of SQL tools, including explanations of why they are appropriate | Deferred until after initial experimentation |
| 6. SQL generation and validation | Generate the chosen query and assess its correctness against the business question and source assumptions | Later; detailed specification open |
| 7. Query decomposition and explanation | Specify and implement the final user-facing explanation of how the actual generated query answers the business question | Last; detailed specification open |

These are product-development milestones, **not additional stages of the analytical methodology**. Milestones 1 and 2 together define the first working prototype. Later milestones are an incremental plan, not a completed design or implementation.

## 3. First working prototype

### In scope

- An independent application with a live, AI-powered chat interface.
- A natural-language business question as the only mandatory input.
- Optional data source or schema information when supplied; no mandatory database connection.
- Stage 1: interpret the business question and define the expected result in plain language, including what each output row represents.
- Stage 2: identify the relevant data requirements; ground analysis in the supplied schema if available, otherwise distinguish known information, assumptions and unresolved source details.
- Stage 3: analyze logical requirements using the existing four dimensions (Granularity, Filtering, Calculations, Data Combining), and identify necessary logical dependencies.
- Interactive clarification, challenge, and refinement of the analysis while retaining the conversation context.
- Clear, professional explanations suitable for a business analyst, without unnecessary jargon.

The prototype should be useful without a schema. Missing information must not be invented and presented as fact. When required data or semantics are unknown, distinguish conditional analysis from verified claims.

### Explicitly deferred

- Full specification of Stage 4 — SQL Strategy & Generation.
- Automated selection and justification of specific SQL constructs as a completed feature.
- Generation and validation of a final SQL query.
- Decomposition and explanation of the generated SQL query. This is the **last** user-facing step and remains a central product requirement, not an optional add-on.
- Production-level architecture, comprehensive database integrations, and other features not needed for the initial experiment.

A logical plan is not a SQL query. The first prototype should not pretend to deliver capabilities that have not been specified yet.

### Initial acceptance checks (working criteria for the experiment)

| Check | Expected behavior |
| --- | --- |
| Simple business question | Understands the question and describes the requested output clearly |
| No schema supplied | Remains useful; does not claim invented tables, columns or keys are real |
| Schema supplied | Grounds the analysis in the information available and identifies relevant gaps |
| Logical requirements | Recognizes relevant calculations, filters, granularity and data combining without forcing irrelevant complexity |
| Follow-up question | Retains the current business context and explains or revises the analysis |
| Scope boundary | Does not jump ahead to SQL selection, generation or query decomposition |
| Real interaction | The analyst can actually use the independent AI chat rather than read a scripted conversation |

These are provisional prototype checks derived from the agreed scope, not final product acceptance criteria or proof of methodological completeness.

## 4. First experiment and next decision

Start with simple business questions, progressively increase complexity, and record failures and useful behaviors observed in the running prototype. Review the results before deciding what to change or how to continue into SQL strategy.

Do not reopen the five-stage framework or four analytical dimensions without a concrete reason. Do not move directly to query decomposition or treat it as a prerequisite for the initial prototype.

## 5. Relationship to project documentation

- [Product Definition v0.1](product-definition-v0.1.md): who the product is for, what it receives, the full intended output, and the live advisory interaction.
- [Methodology v0.1](methodology-v0.1.md): the analytical framework, its current baseline and open methodological questions.
- This roadmap: **what to build and test next**, and which capabilities are deferred.

References to Stage 4 as the next *methodological* work item in the methodology document do not mean that Stage 4 should be completed before building the initial product. The current product-development priority is the working prototype for Stages 1–3.

## 6. Current checkpoint

**Next action:** prepare the minimal implementation of the standalone AI chat prototype and wire it to the existing Stage 1–3 methodology.

Technology choices, deployment arrangements, model/provider selection, and implementation details remain open. This document records the plan; it does not claim that an application has been built or deployed.

Update this checkpoint when a milestone is completed, when its acceptance checks have been evaluated, or when an explicit project decision changes the development order.
