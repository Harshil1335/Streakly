# Streakly deployment guide

These steps describe a proposed deployment. Use only the assessment repository and obtain approval before publishing.

1. **Atlas** — Create a separate production database, scope the app user to readWrite on it and allow Render's outbound addresses. Use a transaction-capable cluster. Keep credentials in Render's secret settings.
2. **Render** — Create a Node web service rooted at server. Use Node 24, build with `npm ci --omit=dev`, start with `npm start` and set health path /api/health. Use Render's PORT. Set NODE_ENV=production, MONGODB_URI, a fresh private JWT_SECRET, JWT_EXPIRES_IN=7d and CORS_ORIGIN equal to the final HTTPS frontend origin without a trailing slash. Verify the single trusted proxy hop matches the deployment.
3. **Catalog** — From a trusted server environment using the production connection, run `npm run seed` and `npm run seed:verify`. Confirm eight entries. Never run the demo seed in production.
4. **Vercel** — Use client as project root, Node 24, Vite, `npm ci`, `npm run build` and output dist. Set VITE_API_BASE_URL to the Render HTTPS address ending in /api. The included vercel.json routes SPA requests to index.html. Rebuild after changing frontend variables.
5. **Smoke checks** — Verify HTTPS, health, CORS, registration, sign-in, page reload on /dashboard, a check-in and undo, and badge visibility. Review sanitized logs for startup or database errors. Verify a disallowed origin cannot read responses. Monitor 429 and 5xx responses. Roll back to the last working build if required.

The frontend only needs its public API base URL. Never publish .env files, tokens, database URIs or demo passwords.
