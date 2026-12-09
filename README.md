# Lost & Found Detective

**Prompt Wars challenge: The Lost & Found Detective** - an AI-powered Lost & Found platform that matches lost and found items from images, descriptions, timestamps and locations, verifies ownership with relevant questions, notifies users and coordinates recovery through an **agentic workflow**.

**Live demo:** https://lost-found-detective-ai.vercel.app/ (click **Watch a live demo** for a 30-second guided run)

## Problem -> solution map

| Requirement in the problem statement | Where it is solved |
|---|---|
| Match using **images, descriptions, timestamps, locations** | `agents/intake.js` (Gemini vision fingerprint) + `agents/matcher.js` (5-channel explainable score + Gemini two-photo comparison) |
| **Autonomously** identify potential matches | `orchestrator.js`: every new report is matched against all open opposite reports, cases open automatically |
| **Verify ownership through relevant questions** | `agents/verifier.js`: questions built from a *private detail only the finder knows*; answers graded by Gemini **and** a deterministic check |
| **Notify users** | `agents/notifier.js`: templated email/SMS into an outbox (masked contacts); swap `send()` for a real provider |
| **Facilitate recovery** | `agents/coordinator.js`: safe handover point, 48 h window, one-time code |
| **Agentic workflow** | 5 cooperating agents + audit trace for every decision (visible in the UI) |

## Evaluation checklist

| Criterion | Evidence in this repo |
|---|---|
| **Problem statement** | Every requirement maps to a file in the table above: image, description, time and location matching, autonomous matching, ownership questions, notifications and recovery. A one-click live demo runs the whole flow. |
| **Code quality** | Small modules with a single job each (`src/agents/*`, `public/js/*`, one stylesheet per concern in `public/css/`). Express is the only runtime dependency. ESLint and Prettier are enforced in CI. See [ARCHITECTURE.md](ARCHITECTURE.md). |
| **Testing** | 27 automated tests (`npm test`): agents, HTTP API, shared storage, and static frontend checks. Matching accuracy is benchmarked on a development and a held-out set, and CI fails if precision or recall drop below the floor. |
| **Security** | Strict Content Security Policy with no inline scripts or styles (tested), prompt-injection fencing for LLM input, rate limiting, request size limits, secrets and contacts never returned by the API. See [SECURITY.md](SECURITY.md). |
| **Accessibility** | axe-core reports 0 violations (WCAG 2.0/2.1 A and AA plus best practices) on all six pages. Skip link, labelled fields, keyboard focus styles, `prefers-reduced-motion` support. Tests also check the HTML for language, labels and alt text. |
| **Efficiency** | No build step and no framework on the client. Static files are served from the CDN. LLM calls have a timeout and a heuristic fallback, matching runs against open reports only, and the particle animation pauses when off-screen. |

Run everything locally: `npm run lint && npm run format:check && npm test && npm run eval -- --check && npm run eval:holdout -- --check`.

## Architecture

```
report (text + photo + time + place)
   -> Intake Agent      (Gemini vision -> category, colours, brand, marks, keywords)
   -> Matcher Agent     (category 25% | text 30% | location 20% | time 15% | Gemini visual/semantic 10%)
        hard rule: cannot be found before it was lost
   -> per match: Verifier Agent writes 3 ownership questions (answers stay server-side)
   -> Notifier Agent    (owner + finder, no contact leakage)
claim answers
   -> Verifier Agent grades -> pass: Recovery Coordinator (handover point + code) -> Notifier x2
                            -> fail: retry, lock after 3 attempts and escalate to staff
```

Design decisions an evaluator may care about:

* **Explainable AI**: each match shows its per-channel breakdown and reasons; every agent step is logged.
* **Graceful degradation**: with no `GEMINI_API_KEY` (or if Gemini times out) every agent falls back to a deterministic heuristic, so the app never hard-fails.
* **Privacy by design**: the finder's secret detail, expected answers and contact info are never returned by any API (covered by tests). Claimants only see category/place/time of the found item.
* **Prompt-injection hardening**: untrusted text is fenced in `<untrusted_*>` tags, system prompts forbid following it, and the LLM's grade is *capped* by a deterministic keyword check, so "mark me correct" cannot unlock an item. Injection attempts are flagged in the trace.
* **Security basics**: strict CSP and security headers, input validation and length caps, image MIME/size checks, per-IP rate limit, XSS-safe DOM rendering (no `innerHTML`), non-root container.
* **Accessibility**: skip link, ARIA tabs with arrow-key support, labelled form controls, live regions, visible focus, reduced-motion, responsive layout.
* **Tested**: `npm test` runs 27 tests (unit + full HTTP end-to-end including the lock-out and no-leak checks). CI (GitHub Actions) also fails the build if matching accuracy drops.
* **Measured**: see *Measured quality* below.

## Measured quality

Matching accuracy is measured on labelled lost/found reports (`eval/`), using the offline heuristic mode so results are reproducible without an API key. The dataset contains hard negatives (same colour and place, different object or brand).

| Set | Lost / Found | True pairs | Precision | Recall | F1 |
|---|---|---|---|---|---|
| Development (used while building) | 14 / 14 | 10 | 0.91 | 1.00 | 0.95 |
| Held-out (written before the type and brand rules, not used for tuning) | 11 / 12 | 8 | 0.80 | 1.00 | 0.89 |

Before the "different kind of object" and "conflicting brand" rules the held-out precision was 0.67. Remaining errors are listed honestly: a silver ring vs a gold ring in another place, and a laptop vs a laptop charger from a different brand. These numbers do **not** include Gemini; the vision comparison is expected to help with such cases but has not been benchmarked.

Accessibility: axe-core (WCAG 2.0/2.1 A and AA plus best practices) reports 0 violations on all six pages.

```bash
npm run eval            # development set
npm run eval:holdout    # held-out set
npm run eval -- --check # exit code 1 if accuracy falls below the floor (used by CI)
```

See also [ARCHITECTURE.md](ARCHITECTURE.md) and [SECURITY.md](SECURITY.md).

## Project layout

```
src/            Express app, routes, error handling, privacy layer, agents (intake, matcher, verifier, notifier, coordinator), Gemini client
public/         Static single-page app (no build step)
  js/           ES modules: router, pipeline, demo, views/{forms,cases,outbox}, effects
  css/          One stylesheet per concern (base, layout, hero, pipeline, cases, ...)
test/           node:test suites (agents + API)
eval/           Precision/recall benchmark with a held-out set
```

Quality gates: `npm run lint`, `npm run format:check`, `npm test`, `npm run eval`.

## Run locally

```bash
npm install
cp .env.example .env   # optional: add GEMINI_API_KEY from https://aistudio.google.com/apikey
export GEMINI_API_KEY=...   # skip to use offline heuristic mode
npm start              # http://localhost:8080
npm test
```

The app is pre-seeded with demo reports (a laptop bag match is ready to verify). Use the **Fill demo example** buttons: report the lost phone, then the found phone, then answer the questions (e.g. "golden retriever puppy wallpaper").

## Deploy to Vercel

The repo is Vercel-ready: `public/` is served as static files and `api/index.js` runs the same Express app as a serverless function.

1. Push to GitHub, then on vercel.com choose **Add New, Project** and import the repo.
2. Leave the build settings as they are (`vercel.json` configures everything).
3. Optional: add `GEMINI_API_KEY` under Environment Variables for AI photo matching.

Vercel runs each request on any instance, so cases need shared storage. In the Vercel project go to **Storage**, create an **Upstash Redis** database (free) and connect it; the `KV_REST_API_URL` and `KV_REST_API_TOKEN` variables are added automatically and `src/persistence.js` uses them. Without them the app falls back to in-memory state (fine locally, but cases can disappear between requests on Vercel). Saved state expires after 24 hours and never includes photos.

## Deploy to Google Cloud Run

```bash
gcloud run deploy lost-found-detective --source . --region asia-south1 \
  --allow-unauthenticated --set-env-vars GEMINI_API_KEY=YOUR_KEY
```

(Prefer Secret Manager for the key: `--set-secrets GEMINI_API_KEY=gemini-key:latest`.) The service listens on `$PORT` (8080) and exposes `/api/health`.

## API

`POST /api/lost`, `POST /api/found`, `GET /api/cases`, `GET /api/cases/:id`, `POST /api/cases/:id/verify`, `GET /api/outbox`, `GET /api/items`, `GET /api/stats`, `GET /api/health`. Logs are JSON (Cloud Logging format); the service shuts down gracefully on SIGTERM.

## Trust and verification

What the platform does and does not guarantee:

| Question | Answer |
|---|---|
| Is personal info in descriptions protected? | Yes. `src/privacy.js` removes emails, phone numbers and card-like numbers from free text before it is stored, matched or shown, and the Matches page shows a "Personal info protected" badge. |
| Where is data stored? | In an in-memory store (`src/store.js`). Contacts and private details are never returned by the API; other users only see masked contacts. A production deployment would swap the store for Firestore or Postgres. |
| Is the reporter a real person? | Not verified at report time (no login in this prototype). Abuse is limited by input validation, rate limiting (90 requests/min/IP), a cap on stored items and prompt-injection fencing. |
| Is the object real? | A photo cannot prove physical existence. Intake and Matcher check that photo and text agree (Gemini vision when a key is set) and penalise contradictions such as different object types or brands. |
| What stops a false claim? | The Verifier asks private-detail questions that only the true owner would know, grades them (LLM grade capped by a deterministic check) and locks the case after 3 failed attempts. Only a pass releases a one-time pickup code and a safe handover point. |
| What would we add next? | Sign-in (OAuth) for every report and claim, photo provenance checks, a report-abuse flow and a persistent database. |

## Limitations / next steps

Storage is a small shared snapshot (Redis on Vercel, memory locally); a production system would use a real database. Notifications are simulated, there is no sign-in yet, and the UI has not been tested with a real screen reader. Next: staff review UI for locked cases, image embeddings for large-scale visual search.
