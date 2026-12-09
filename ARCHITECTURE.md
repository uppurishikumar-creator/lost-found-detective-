# Architecture

```mermaid
flowchart LR
  U[Owner / Finder] -->|report + photo| API[Express API<br/>validation, rate limit, CSP]
  API --> O{Orchestrator}
  O --> I[Intake Agent<br/>Gemini vision / heuristic]
  I --> M[Matcher Agent<br/>5-channel explainable score<br/>+ Gemini photo comparison]
  M -->|score >= threshold| V[Verifier Agent<br/>private-detail quiz]
  V --> N[Notifier Agent<br/>masked contacts]
  U2[Claimant answers] --> G[Verifier: grade]
  G -->|pass| C[Recovery Coordinator<br/>handover point + one-time code]
  G -->|3 fails| L[Locked, escalate to staff]
  C --> N
  O -.audit trace.-> T[(Trace per report / case)]
```

## Components

| Module | Responsibility |
|---|---|
| `src/server.js` | Builds the app: middleware order, static files, graceful shutdown |
| `src/routes.js` | The HTTP API routes (public projections only) |
| `src/request-log.js` | Structured request logging without bodies or contact details |
| `src/errors.js` | Final error handler: safe client messages, full detail only in logs |
| `src/privacy.js` | Removes emails, phone numbers and card-like numbers from free text |
| `src/security.js` | Validation, sanitising, prompt-injection fencing, rate limit, security headers (CSP) |
| `src/orchestrator.js` | Runs the agent workflow and writes the audit trace |
| `src/agents/intake.js` | Photo + text to structured fingerprint (category, colours, brand, marks) |
| `src/agents/matcher.js` | Explainable scoring: category 25%, text 30%, location 20%, time 15%, Gemini 10% + hard rules |
| `src/agents/verifier.js` | Writes ownership questions, grades answers with a deterministic cap on the LLM grade |
| `src/agents/notifier.js` | Templated email/SMS into an outbox; masked contacts |
| `src/agents/coordinator.js` | Handover point, 48 h window, one-time code |
| `src/llm.js` | Gemini REST client: JSON mode, timeout, one retry, returns `null` so agents fall back |
| `src/store.js` | In-memory store behind a small interface (swap for Firestore without touching agents) |

## Hard rules in the Matcher (general, not dataset specific)

1. An item cannot be found before it was lost (30 min clock-drift tolerance).
2. If both reports name a kind of object and the kinds never overlap (phone vs earbuds), the match is capped at 0.35.
3. If both name a brand and the brands differ, the score is multiplied by 0.85.

## Graceful degradation

Every agent has a deterministic fallback. If `GEMINI_API_KEY` is missing, Gemini times out or returns invalid JSON, the system keeps working in "offline heuristic mode" and the UI badge says so.

## Why in-memory storage

It keeps the demo zero-setup on Cloud Run. State is lost when an instance restarts. The `Store` class is the only place to change to add Firestore.
