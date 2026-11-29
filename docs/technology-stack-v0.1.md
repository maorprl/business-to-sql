# Business to SQL — Technology Stack v0.1

**Date:** 2026-11-29  
**Status:** Initial implementation direction. OpenRouter and free-only AI usage are explicit user decisions; the remaining stack is the previously proposed working baseline. Exact versions and implementation details remain open. No implementation or empirical validation has been performed.

## 1. Context

This document complements [Technical Architecture v0.1](technical-architecture-v0.1.md) and [Prototype Scope v0.1](prototype-scope-v0.1.md). The prototype is an independent AI SQL advisor, with minimal infrastructure and full analytical workflow. The methodology's integration review remains open.

## 2. Technology stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React + Next.js | Chat and analysis inspection panel |
| Visualization | React + SVG; React Flow if needed | Structured, interactive SQL explanations; no image generation |
| Backend | Next.js + TypeScript | Server-side workflow controller and API |
| AI integration | Vercel AI SDK with OpenRouter-compatible adapter | Provider abstraction and model calls |
| AI gateway | OpenRouter | Access to free models only |
| Structured outputs | JSON + Zod | Typed intermediate outputs and runtime validation |
| Knowledge | Existing GitHub Markdown files + structured identifier index | Retrieval by stage, identifier and dependencies |
| State | Structured JSON + conversation history | Persist and update analytical context |
| Persistent database | Supabase, deferred until needed | Optional storage of conversations and analytical state |
| Tests | Vitest | Automated unit and integration checks |
| Hosting | Vercel | Initial personal/noncommercial prototype deployment, subject to plan limits |
| Version control | Existing GitHub repository | Source code, methodology and documentation |
| SQL dialect | BigQuery | Initial dialect; fdb schema is a development fixture, not hardcoded product logic |

## 3. AI access — mandatory free-only policy

- Use OpenRouter instead of direct Gemini API integration.
- Only explicitly free models may be invoked. Model selection is configurable; no particular model has been approved yet.
- Prefer a fixed free model per evaluation run for reproducibility. Record the actual model used.
- The OpenRouter free router may be considered for exploratory use, but must not introduce paid routing or undermine controlled evaluation.
- No automatic fallback to paid models, no paid credits required, and no silent substitution of paid providers.
- Enforce free-only model selection server-side. Reject an unverified or paid model, and fail clearly if no eligible model is available or a quota is exhausted.
- Store OPENROUTER_API_KEY server-side as an environment secret; never expose it to the browser or commit it to GitHub.
- Select models based on observed analytical accuracy, structured output capability, context capacity and availability.
- Validate returned JSON with Zod; use provider-enforced structured output where supported. Do not treat schema conformity as proof of semantic correctness.
- Free model availability, pricing and request quotas can change. Verify current eligibility and account limits before selecting models or running evaluations. Reference: https://openrouter.ai/docs and https://openrouter.ai/collections/free-models.
- Use non-sensitive schema and synthetic/test data initially; assess provider data handling before introducing private data.

## 4. Cost and implementation constraints

Target zero incremental service charges for the initial prototype, subject to current free-tier eligibility and quotas. This is a target, not a guarantee. Avoid unnecessary model calls, unbounded retries, vector infrastructure and a full deterministic rule engine. Vercel Hobby is intended for personal/noncommercial use; reassess hosting terms before commercial deployment. Supabase is not required for the first implementation unless persistent storage becomes necessary.

## 4.1. Visualization constraint

Visual SQL Explanation is mandatory for the prototype. Render validated structured specifications in React/SVG, with React Flow only if graph complexity warrants it. Avoid a dedicated AI request by default; derive visual descriptions from the same solution output. No paid visualization or image-generation service. See [implementation specification](implementation-specification-v0.1.md).

## 5. Next step — Implementation Specification

Prepare a unified implementation specification covering:

1. **Data Model:** structured analytical state, patterns, decisions, SQL solution and validation; facts versus assumptions versus missing information.
2. **Knowledge Retrieval:** authoritative Markdown sources, indexing, stage/identifier/dependency-based retrieval, and traceability to source versions.
3. **Workflow Controller:** stage transitions, AI/code responsibilities, model-call budget, clarification, validation, error handling and state updates.
4. **API & UI:** interfaces between server, chat and analysis panel; model configuration and safe error display.
5. **Testing:** unit/integration tests, semantic and execution evaluation using controlled fixtures, acceptance criteria and reproducibility.

Design contracts before implementation. Do not reopen approved product scope or methodology merely to select technology. No particular database schema, SDK version, model ID, call count or quantitative acceptance threshold is fixed by this document.
