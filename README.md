# NagarNexus AI — Predictive Urban Infrastructure Intelligence

**Tagline:** Predict Today. Prevent Tomorrow.  
**Hackathon:** Hack Uttar Pradesh 2026  
**Track:** Spatial Web & Smart Civic Infrastructure

NagarNexus AI transforms reactive civic complaint management into a proactive, spatially aware, and explainable urban infrastructure intelligence platform.

## Core Capabilities

1. **Multimodal AI Issue Detection (`POST /api/ai/analyze`)** — Server-side Gemini (`gemini-helium`) via the `@google/genai` Interactions API inspects uploaded photographs and descriptions, returning structured JSON (`issue_type`, `severity`, `confidence`, `risk_score`, `recommended_department`, `recommended_action`, `explanation`). Text-only submissions are explicitly flagged as unverified visually.
2. **Geospatial Intelligence System** — Interactive Leaflet + OpenStreetMap map with category/severity/ward/department filters, GeoJSON risk zones, heatmap density overlays, and click-to-pin coordinate picking.
3. **Duplicate Complaint Detection** — Combines Haversine proximity, category match, and Jaccard text similarity. Matches are suggested for human officer review and never auto-discarded.
4. **Explainable Priority Engine** — Weighted formula combining severity (35%), public safety (25%), recurrence (20%), open duration (10%), spatial density (10%), and weather multiplier. Officers may override scores only with a mandatory explanation logged to `audit_logs`.
5. **Predictive Risk Intelligence** — Transparent heuristic baseline risk scoring per ward/zone supported by historical counts, 30-day velocity, and live Open-Meteo rainfall context (with clearly labeled simulated fallback).
6. **What-If Simulation & Natural Language Civic Search** — Simulate delayed maintenance or crew constraints, and ask natural-language questions backed exclusively by validated parameterized PostgreSQL queries.
7. **Full Role-Based Portals** — Public showcase, Citizen Portal, Municipal Command Portal, and Admin / Super Admin Portal.

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Leaflet (OpenStreetMap), Recharts, Lucide Icons
- **Backend:** Node.js, Express, TypeScript (`tsx server.ts`), Zod validation
- **Database:** Cloud SQL for PostgreSQL (17 relational tables via Drizzle ORM)
- **Authentication:** Firebase Authentication (Google Sign-In verified server-side via `firebase-admin`)
- **AI:** `@google/genai` Interactions API (server-side only)

## Setup & Environment

See `.env.example` for required environment variables (`GEMINI_API_KEY`, `APP_URL`, and Cloud SQL `SQL_*` parameters injected at runtime).

```bash
npm install
npm run build
npm run start
```

## Demonstration Data Notice

Initial wards, complaints, risk zones, predictions, and maintenance tasks are synthetic demonstration records modeled for **Lucknow, Uttar Pradesh**. No real citizen personal data is stored. Administrators can reconfigure city metadata, wards, and departments via the Admin Portal.
