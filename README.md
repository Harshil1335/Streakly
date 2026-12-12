# Streakly

A MERN habit tracker by Harshil Bhardwaj. Streakly helps people track habits that follow different schedules. A Friday walk and a Monday walk can keep the same weekday streak alive, even with the weekend off.

![Streakly dashboard with synthetic data](docs/dashboard-1280.png)

[Mobile dashboard](docs/dashboard-375.png) · [Sign in](docs/sign-in.png) · [API](docs/API.md) · [Deployment](docs/DEPLOYMENT.md) · [AI development log](docs/AI_DEVELOPMENT_LOG.md)

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 18, Vite 8, React Router 7, Axios |
| Backend | Node.js 24, Express 4 |
| Database | MongoDB Atlas or local MongoDB, Mongoose 9 |
| Security and validation | JWT, bcryptjs, Zod 4, Helmet, Express Rate Limit |
| Testing | Node.js test runner, MongoDB Memory Server |

## Screenshots

### Dashboard and sign-in

| Desktop dashboard | Mobile dashboard | Sign-in |
| --- | --- | --- |
| ![Streakly desktop dashboard](docs/dashboard-1280.png) | ![Streakly mobile dashboard](docs/dashboard-375.png) | ![Streakly sign-in](docs/sign-in.png) |

These existing captures show the dashboard and sign-in. The supplied files did not include habit management, analytics or achievements screenshots, so I have not added images for those pages.

### Automated tests

[View the successful local test output](docs/code0-evidence/tests-passing.txt). It records 71 passing tests with zero failures or skips. This is a text record rather than a screenshot.
## What you can do

1. Register, sign in and create a daily, weekday or custom habit.
2. Check off today's scheduled habits. Undo a check-in if needed. Archive to retain history or permanently delete a habit and its check-ins.
3. Review current and best streaks, weekly progress, completion trends, yearly heatmaps and eight achievements. Perfect Week requires all scheduled habits on seven consecutive eligible days.
4. Update your name or change your password. Password changes invalidate existing sessions.

## Assessment background

Streakly is the MERN edition of my existing HabitForge project. The assessment version retains the React pages, scheduling rules and REST interface. It replaces Prisma and MySQL with MongoDB and Mongoose on a fresh database. Changes include transactional deletion, concurrency tests, timezone corrections, separate overall streak evaluation, JWT revocation and the new Streakly visual identity. The database retains the HabitForge name for continuity. No production user data was imported.

## Architecture

```mermaid
flowchart LR
  A[React / Vite] --> B[Axios]
  B --> C[Express routes]
  C --> D[JWT and Zod]
  D --> E[Controllers]
  E --> F[Services]
  F --> G[Streak and achievement engines]
  F --> H[Mongoose]
  H --> I[(MongoDB replica set)]
```

- **client/src** contains pages, reusable components, authentication context, route guards and API clients.
- **server/src** contains configuration, middleware, validators, routes, controllers, services, models and calculation utilities.
- **server/seeds** supplies the catalog and optional synthetic data. **server/tests** contains disposable database tests and timezone cases. Engine unit tests live alongside the utilities.

### Data model

| Collection model | Relationships and constraints |
| --- | --- |
| User | Unique normalized email, bcrypt hash, private token version |
| Habit | User reference, schedule, target weekdays, appearance and optional archive timestamp |
| HabitCheckIn | User and habit references, unique habit plus local calendar date, user/date lookup index |
| Achievement | Unique catalog name, requirement type and positive threshold |
| UserAchievement | Unique user/achievement pair and indexed unlock history |

ObjectIds become string IDs in JSON. Check-ins store local YYYY-MM-DD keys using the supplied IANA timezone. API timestamps retain the existing ISO representation. Unscheduled days are neutral. An incomplete today gets a grace period. MongoDB references do not cascade automatically, so permanent deletion removes related check-ins in a transaction. A check-in writes the parent in its transaction to coordinate concurrent deletion and archival.

## Run locally

Use Node.js 24, npm and MongoDB Atlas or a local replica set. Use PowerShell. If you already have the repository, skip cloning and open its server directory. Skip copying examples if you already have local environment files.

```powershell
git clone https://github.com/Harshil1335/Streakly.git
Set-Location Streakly/server
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Save the generated value privately as JWT_SECRET. Configure server/.env using the following settings.

| Variable | Value |
| --- | --- |
| MONGODB_URI | Atlas driver URI with a database name, or the local replica-set URI in the example |
| JWT_SECRET | Random secret generated above |
| JWT_EXPIRES_IN | 7d |
| NODE_ENV | development |
| PORT | 5000 |
| CORS_ORIGIN | http://localhost:5174 or comma-separated exact frontend origins |
| DEMO_PASSWORD | Optional development seed password, at least 12 characters and at most 72 UTF-8 bytes |
| SEED_TIMEZONE | Optional IANA timezone, defaults to Asia/Kolkata |

**Atlas setup.** Create a cluster and a database user scoped to readWrite on habitforge_mern. Allow your current IP. Copy the driver URI, set its database path to /habitforge_mern and URL-encode credentials. Keep the URI in the backend environment only.

**Local alternative.** Start MongoDB with a dedicated empty data directory, then initialize a single-node replica set once. Run these commands in separate terminals with mongod and mongosh installed.

```powershell
New-Item -ItemType Directory -Path "$HOME/streakly-db" -Force
mongod --dbpath "$HOME/streakly-db" --replSet rs0 --bind_ip 127.0.0.1
```

```powershell
mongosh --eval 'rs.initiate()'
```

Wait for a writable primary. From the server terminal run the following.

```powershell
npm run seed
npm run seed:verify
npm run dev
```

Optionally set DEMO_PASSWORD locally and run `npm run seed:demo` in development. Sign in with demo@habitforge.example and that password. The seed creates six synthetic habits and 90 days of sample activity. Repeated runs leave an existing demo account alone.

In a second terminal from the repository root start the frontend.

```powershell
Set-Location client
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Set VITE_API_BASE_URL to http://localhost:5000/api in client/.env. Visit http://localhost:5174. Only public configuration belongs in Vite variables.

## Verification

Run `npm test` in server and `npm run build` in client. The tests use node:test, native fetch and temporary MongoDB replica sets. First execution downloads a MongoDB binary. No Atlas credentials are needed. Run `npm audit` in both directories to check dependency advisories.

The December 12, 2026 local run passed 71 tests with zero failures or skips, including parent tests. The production build passed. Headless Chrome signed in with synthetic data and loaded dashboard, habits, analytics, achievements, profile and password settings at 1280 and 375 pixels without page-level horizontal overflow. External font requests were blocked during capture. Hosted frontend checks are conditional on a future deployment.

### Manual end-to-end checklist

The checklist below is for reviewers. Items are unverified unless the reviewer performs them.
- [ ] Create all three frequencies, edit a custom name and confirm the days remain selected.
- [ ] Complete and undo a scheduled habit. Verify off-day controls and streak refresh.
- [ ] Archive, restore and delete. Verify retained versus removed history.
- [ ] Check weekly totals, trend filters, heatmap scrolling and recent awards.
- [ ] Edit the profile, try an incorrect current password and then change it successfully. Sign in again.
- [ ] Test empty, loading and error states on a phone and desktop. If hosted, refresh a deep link on the hosted frontend.

## Limitations and future improvements

Schedule edits and restoration can reinterpret past eligibility. Schedule history would preserve previous rules. Analytics still reads lifetime history for streaks. Large accounts may benefit from incremental summaries and pagination. Bearer tokens use localStorage and are accessible to page scripts. A cookie-based session design would need CSRF protection. Rate limiting is per API process. The app has been tested locally. Hosted deployment is optional and was not performed.

## AI development

Code0 contributed model design, authentication and concurrency reviews, automated calendar tests and final review. Codex implemented the migration, independently verified recommendations, revised tests and prepared documentation. The [development log](docs/AI_DEVELOPMENT_LOG.md) distinguishes the contributions and records decisions, including why the parent transaction write was retained.
