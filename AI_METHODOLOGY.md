# AI Methodology & Transparency Policy

NagarNexus AI prioritizes honesty, explainability, and human oversight:

1. **Image Verification Honesty:** `ai_image_verified` is `true` **only** when actual image bytes are transmitted to the server-side Gemini multimodal model (`gemini-helium`). Text-only reports and heuristic fallback runs always return `ai_image_verified: false`.
2. **Structured Output Validation:** All model responses are constrained via JSON Schema and validated server-side before saving.
3. **Deterministic Fallback:** If the Gemini API key is unavailable or returns an upstream error, `buildHeuristicAnalysis` provides a clearly labeled deterministic baseline (`engine_mode: 'baseline_heuristic'`).
4. **Baseline Predictive Risk:** Ward risk scores (0–100) represent transparent heuristic estimates computed from historical count, 30-day recurrence, spatial proximity, and rainfall sensitivity — not black-box validated ML forecasts.
5. **Natural Language Search Safety:** User questions are routed to explicit, parameterized Drizzle ORM queries. The server never executes model-generated SQL.
