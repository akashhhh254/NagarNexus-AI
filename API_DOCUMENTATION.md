# API Documentation — NagarNexus AI

## Public & Read Endpoints
- `GET /api/health` — Service health probe
- `GET /api/bootstrap` — City config, wards, departments, and aggregate summary stats
- `GET /api/complaints` — Filtered list (`category`, `severity`, `status`, `wardId`, `departmentId`, `search`, `mine`)
- `GET /api/complaints/nearby` — Haversine proximity search (`lat`, `lng`, `radiusMeters`)
- `GET /api/complaints/:id` — Full complaint detail with images, history, inspections, duplicates, and risk assessment
- `GET /api/geospatial/zones` — Risk zones plus GeoJSON `FeatureCollection`
- `GET /api/intelligence/predictions` — Ward predictions with supporting evidence
- `GET /api/intelligence/weather` — Open-Meteo observation (with transparent simulated fallback)
- `POST /api/intelligence/search` — Safe parameterized Natural Language Civic Search
- `POST /api/intelligence/what-if` — Resource & delay scenario simulator
- `GET /api/maintenance/tasks` — Scheduled preventive/reactive tasks
- `GET /api/analytics/summary` — Dashboard metrics, ward/department/risk aggregates
- `GET /api/analytics/export` — Downloadable CSV report (formula-injection protected)
- `POST /api/ai/analyze` — Server-side multimodal Gemini issue inspection (rate-limited)

## Authenticated Endpoints (`Authorization: Bearer <firebase-id-token>`)
- `GET /api/auth/me` — Sync and fetch user profile
- `POST /api/complaints` — Submit geo-tagged issue (runs priority + duplicate engine)
- `POST /api/complaints/:id/evidence` — Attach additional evidence photograph
- `POST /api/complaints/:id/feedback` — Citizen resolution rating & comment
- `PATCH /api/complaints/:id/status` — Update complaint status (`officer`, `admin`, `super_admin`)
- `POST /api/complaints/:id/assign` — Confirm routing & dispatch crew (`officer`, `admin`, `super_admin`)
- `POST /api/complaints/:id/inspect` — Log field inspection report (`officer`, `admin`, `super_admin`)
- `POST /api/complaints/:id/override-priority` — Audited manual priority override
- `POST /api/duplicates/:id/resolve` — Confirm link or dismiss duplicate suggestion
- `POST /api/maintenance/tasks` / `PATCH /api/maintenance/tasks/:id` — Manage maintenance schedule
- `POST /api/intelligence/recompute` — Recalculate ward baseline risk scores
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `GET /api/admin/audit-logs`, `PATCH /api/admin/settings/:key`, `POST /api/admin/departments`, `POST /api/admin/wards` (`admin`, `super_admin`)
