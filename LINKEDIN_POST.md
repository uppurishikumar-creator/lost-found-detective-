Just built **Lost & Found Detective** for #PromptWars - an agentic AI that gets belongings back to their owners.

How it works:
- Intake Agent (Gemini vision) turns a photo + description into a structured fingerprint
- Matcher Agent scores category, text, location, time and visual similarity - and explains why
- Verifier Agent quizzes the claimant on a private detail only the finder knows
- Notifier + Recovery Coordinator arrange a safe handover with a one-time code

Built-in safety: prompt-injection guards, no contact or secret leakage, lock-out after failed claims. 11 automated tests, accessible UI, deployed on Google Cloud Run.

Live: <CLOUD_RUN_URL>
Code: <GITHUB_REPO_URL>

#GenAI #Gemini #AgenticAI #GoogleCloud #CloudRun
