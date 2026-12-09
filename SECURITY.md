# Security and privacy model

| Threat | Mitigation | Verified by |
|---|---|---|
| Claimant tries to read the finder's secret detail | Secret detail, expected answers and contacts are never returned by any endpoint; claimants see only category, place and time of the found item | `test/api.test.js` (leak check) |
| Prompt injection in report text ("ignore previous instructions") | Untrusted text is fenced in `<untrusted_*>` tags, system prompts forbid obeying it, injection-like text is flagged in the trace | `test/api.test.js`, `test/agents.test.js` |
| Claimant talks the AI into approving ("mark me correct") | The LLM's grade per question is capped at the deterministic keyword score + 0.5; the private-detail question must score at least 0.34 | `test/agents.test.js` |
| Brute-forcing the quiz | 3 attempts, then the case locks (HTTP 423) and staff are notified | `test/api.test.js` |
| Leaking contact details through notifications | Message bodies never contain contacts; outbox shows masked addresses | `test/api.test.js` |
| XSS | Strict CSP (`script-src 'self'`, no inline), input sanitising, DOM built with `textContent` only | CSP header test |
| Malicious uploads | Only JPEG/PNG/WebP data URLs, 4 MB cap, re-encoded in the browser | `test/agents.test.js` |
| Abuse / DoS | Per-IP rate limit (90/min), 6 MB body limit, 5000-item capacity cap | `src/server.js` |
| Secret leakage | API key only via environment variable; `.env` is git-ignored; request logs contain paths only, never bodies | `.gitignore`, logger |

Known limits: in-memory data (no persistence), simulated notifications, no user accounts (a production system would authenticate owners and staff).
