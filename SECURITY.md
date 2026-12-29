# Security Overview — NagarNexus AI

- **Server-Side Secret Isolation:** `GEMINI_API_KEY` and Cloud SQL credentials are read strictly via `process.env` on the Express server and never bundled into the React client.
- **Verified Authentication & RBAC:** Protected routes validate Firebase ID tokens using `firebase-admin` and enforce explicit role checks (`officer`, `admin`, `super_admin`) on municipal and administrative mutations.
- **Parameterized Queries:** All database operations use Drizzle ORM parameterized builders. Natural Language Civic Search maps intent to fixed, typed queries rather than executing generated SQL.
- **Upload & Path Confinement:** Uploaded images are restricted to JPG/PNG/WebP under 3 MB. Demonstration sample image paths are verified inside `src/assets/images/` with `path.resolve` + `path.sep` boundary checks.
- **Safe Output Rendering & CSV Protection:** Map popups construct DOM nodes safely via `textContent`, and CSV exports escape formula-leading characters.
- **Audit Logging:** Priority overrides, status updates, duplicate resolutions, team assignments, and config changes emit immutable rows to `audit_logs`.
