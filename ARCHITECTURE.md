# System Architecture — NagarNexus AI

```
Citizen / Municipal Officer / Admin / Super Admin
                    ↓
       React 19 + Vite + Leaflet + Recharts
                    ↓ (HTTPS REST + Bearer Firebase ID Token)
       Express API Server (server.ts)
         ├── Authentication Middleware (firebase-admin)
         ├── AI Orchestration Service (Gemini Interactions API)
         ├── Civic Engine (Haversine, Duplicates, Priority, Heuristics)
         ├── Safe Natural Language Query Router (Parameterized Drizzle)
         └── What-If Maintenance Simulator
                    ↓
       Cloud SQL for PostgreSQL (17 Relational Tables)
```

## Key Design Decisions

- **Server-Side AI Isolation:** `GEMINI_API_KEY` is never bundled into the browser. All multimodal calls execute through `src/lib/gemini.ts`.
- **Safe Image Handling:** Uploaded images are validated for MIME (`image/jpeg`, `image/png`, `image/webp`) and byte limit (≤ 3 MB). Demo sample images are resolved via strict `path.resolve` + `path.sep` confinement inside `src/assets/images/`.
- **Lazy Connection Pooling:** PostgreSQL connections use discrete `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME` parameters with no eager startup probes.
- **Human-in-the-Loop Governance:** Duplicate links, routing dispatch, and priority overrides require explicit human confirmation and emit rows to `audit_logs`.
