# AI Provider POC Code Review Rules (English, for Codex/OMX)

This file is the review target for the POC code. Chinese original: docs/ai-provider-poc-review-rules.md.

## R1 Module boundary
- ai-provider code must live only under `server/modules/ai-provider/`. No new top-level directories.
- In `server/app.module.ts`, AiProviderModule must be registered inside the business-modules section, BEFORE ViewModule.

## R2 Aggregate files
- The three aggregate files are `server/app.module.ts`, `client/src/app.tsx`, `client/src/api/index.ts`. In this POC only app.module.ts may carry ONE import line + ONE registration line (already done by the orchestrator). The other two files must have ZERO changes.

## R3 API contract
- `shared/api.interface.ts` must be untouched. `PolicyAskResponse` and `InvoiceOcrResult` contracts unchanged. Zero frontend changes.

## R4 Default behavior unchanged
- When AI_ROUTING_POLICY / AI_ROUTING_OCR are unset (or not equal to `third_party`), behavior must be identical to before this POC: policy QA goes through the platform plugin `policy-qa`; invoice recognition goes through the original plugin chain.

## R5 Fallback chain
- Any third_party failure MUST be caught. logger.warn may only log modelRef, route, errorCategory — never the user question text, invoice content, or API keys. After the catch, control must fall through to the existing platform plugin path. The plugin path keeps its original error handling and business fallbacks (manual entry / default copy).

## R6 Error classification and retry
- HTTP 429 / 5xx / network errors / timeouts → RetryableError, retried at most 3 times with backoff 1000/2000/4000 ms.
- HTTP 4xx → NonRetryableError, never retried.
- Final errors thrown upward must carry a category prefix (`[retryable]` / `[non_retryable]`).

## R7 Structured output
- extractJson / extractImageJson must return Record<string, unknown>. JSON parse failure (including fallback extraction failure) must throw, never return a non-object.
- Image scenarios: user message content must be an array [text part, image_url part]. Text scenarios: plain string.

## R8 Credential security
- No plaintext API keys anywhere in code, committed config, or logs.
- ProviderConfig.apiKey may only contain `$ENV_VAR` references. AI_PROVIDERS_CONFIG may only be read from process.env.
- .env.local is gitignored; no .env.local or backup files may exist in the repo.

## R9 Code style
- No `any`. Explicit types on variables and function parameters.
- Backend logging MUST use @nestjs/common Logger, never console.
- Imports: relative imports (./xxx) inside a module are the project's existing style; cross-module imports use @server / @shared aliases.
- Follow project ESLint (@eslint/js + typescript-eslint).

## R10 Extractor conservative principles (invoice-field-extractor.ts)
- Any field that cannot be determined with confidence MUST return null. Never guess.
- `amount` semantics: grand total (price + tax). `taxAmount`: the SMALLER addend of the accounting identity. When there are more than 2 addends, taxAmount MUST be null.
- Amounts may only be returned when the accounting identity holds (grand total = sum of addends, tolerance 0.01). The 2-value sum pattern is intentional (Didi invoices: value pair is net amount + tax, no currency symbol on the total).
- Currency regex must cover all four prefixes: ¥, ￥, CNY, RMB.
- Party names: when a vertical-cross layout is detected (window before a 名称 label contains >= 2 distinct marker chars from [购买销售]), BOTH buyerName and sellerName must be null.
- category may only be non-null when a keyword rule matches (accommodation/meal/transport/office); otherwise null.
- missingFieldNames must NOT count a missing invoiceCode as a gap.

## R11 PDF third-party route (invoices.service.ts recognize)
- Only the non-image (PDF) branch does: download file (30s timeout) → toMarkdownBytes → extractor.
- anydoc conversion error or empty result → fall through to the platform plugin path; never throw raw 500.
- All program fields present AND keyword category matched → normalizeOcrResult directly (zero-AI path).
- Otherwise → extractJson (AI review); the prompt MUST include the pre-extracted fields and the raw Markdown (truncated at 6000 chars).
- The image branch keeps extractImageJson (vision model); PDF logic must not affect it.

## R12 Platform constraints
- No SSE/WebSocket; all calls return once.
- No db.transaction.
- Empty PDF text extraction → BadRequestException with manual-entry message, same as before.

## R13 Test assets
- POC specs read credentials from .env.local; no hardcoded keys; assertions based on real sample ground-truth values.
- Temporary batch-analysis scripts must not be committed.

## Files in review scope
- server/modules/ai-provider/ (all files, including 2 poc specs)
- server/modules/invoices/invoice-field-extractor.ts, invoices.service.ts, invoices.module.ts, invoice-pdf-route.poc.spec.ts
- server/modules/policy/policy.service.ts, policy.module.ts
- server/app.module.ts

## Severity
- P0: guaranteed 500/crash, credential leak, buyer/seller name swapped
- P1: wrong config generated, wrong field value, broken fallback chain
- P2: test gap, style violation
