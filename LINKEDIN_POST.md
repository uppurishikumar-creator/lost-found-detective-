Just built **Lost & Found Detective** for #PromptWars - an agentic AI that gets belongings back to their owners.

How it works:
- Intake Agent (Gemini vision) turns a photo + description into a structured fingerprint
- Matcher Agent scores category, text, location, time and visual similarity - and explains why
- Verifier Agent quizzes the claimant on a private detail only the finder knows
- Notifier + Recovery Coordinator arrange a safe handover with a one-time code

Built-in safety: prompt-injection guards, no contact or secret leakage, lock-out after failed claims. 25 automated tests, measured precision/recall on a held-out set, accessible UI, deployed live.

Live: https://lost-found-detective-ai.vercel.app/
Code: https://github.com/uppurishikumar-creator/lost-found-detective-

#GenAI #Gemini #AgenticAI #PromptWars #BuildWithAI
