# Database Schema (PostgreSQL + Drizzle ORM)

Schema defined in `src/db/schema.ts` across 17 normalized tables:

1. `roles` — Role definitions and permission scopes (`citizen`, `officer`, `admin`, `super_admin`)
2. `departments` — Municipal department SLA hours, active crews, mapped issue categories
3. `wards` — Extensible municipal wards (default: Lucknow, UP) with coordinates & risk baseline
4. `users` — Firebase-synced accounts with role assignments
5. `complaints` — Core geo-tagged issue ledger with AI metadata, priority score, and demo flags
6. `complaint_images` — Uploaded photographs and completion evidence
7. `complaint_status_history` — Chronological transition audit trail
8. `complaint_assignments` — Human-confirmed maintenance squad assignments
9. `geographic_zones` — Risk basins and recurring hotspot polygons/GeoJSON metadata
10. `issue_predictions` — Transparent heuristic baseline ward predictions with evidence arrays
11. `risk_assessments` — Factor-by-factor priority breakdown per complaint
12. `duplicate_matches` — Human-reviewed proximity & text similarity suggestions
13. `maintenance_tasks` — Preventive, reactive, and inspection work schedule
14. `inspection_reports` — Field officer engineering findings and condition ratings
15. `notifications` — Status, risk, and duplicate alerts
16. `audit_logs` — Immutable governance trail for status changes, overrides, and config edits
17. `system_settings` — City metadata, priority weights, and AI configuration
