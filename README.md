# Streakly

A MERN habit tracker for building consistent routines across daily, weekday and custom schedules.

![Streakly dashboard](docs/dashboard-1280.png)

[Mobile dashboard](docs/dashboard-375.png) · [API reference](docs/API.md) · [Deployment guide](docs/DEPLOYMENT.md)

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 18, Vite 8, React Router 7, Axios |
| Backend | Node.js 24, Express 4 |
| Database | MongoDB Atlas or local MongoDB, Mongoose 9 |
| Security and validation | JWT, bcryptjs, Zod 4, Helmet, Express Rate Limit |
| Testing | Node.js test runner, MongoDB Memory Server |

## Screenshots

| Desktop dashboard | Mobile dashboard |
| --- | --- |
| ![Streakly desktop dashboard](docs/dashboard-1280.png) | ![Streakly mobile dashboard](docs/dashboard-375.png) |

## Features

- Create daily, weekday or custom-schedule habits.
- Check in, undo completions, archive habits or permanently delete them.
- Review current and longest streaks, analytics, calendar heatmaps and achievements.
- Update profile details and change passwords. Password changes invalidate existing sessions.

## Project background

Streakly is the MongoDB and Mongoose assessment edition of my original HabitForge project. It preserves the React application, scheduling rules and REST API while introducing MongoDB, transaction-safe check-ins and deletion, timezone improvements, automated integration tests and the Streakly visual identity. It uses a fresh database and does not import production user data.

## Architecture

```mermaid
flowchart LR
  A[React and Vite] --> B[Axios]
  B --> C[Express routes]
  C --> D[JWT and Zod]
  D --> E[Controllers and services]
  E --> F[Mongoose models]
  F --> G[(MongoDB)]
  E --> H[Analytics and achievement engines]
```

The `client/src` directory contains pages, components, authentication context, routes and API clients. The `server/src` directory contains configuration, middleware, validators, routes, controllers, services, models and utilities.

### MongoDB models

| Model | Relationships and constraints |
| --- | --- |
| User | Unique normalized email and protected password hash |
| Habit | User reference, schedule, target weekdays and archive date |
| HabitCheckIn | User and habit references with unique habit/date index |
| Achievement | Unique catalog name and requirement |
| UserAchievement | Unique user/achievement pair and unlock history |

ObjectIds serialize as string IDs. Check-ins use local YYYY-MM-DD calendar keys. Permanent habit deletion removes related check-ins in a transaction. Unscheduled days are neutral in streak calculations, and an incomplete current day has a grace period.

## Local setup

Requirements include Node.js 24, npm and MongoDB Atlas or a local replica set.

```powershell
git clone https://github.com/Harshil1335/Streakly.git
Set-Location Streakly/server
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Put the generated value in `JWT_SECRET` in `server/.env`. Set `MONGODB_URI` to an Atlas URI or the local replica-set URI from `.env.example`. Set `CORS_ORIGIN=http://localhost:5174`.

For Atlas, create a database user with read/write access to `habitforge_mern` and allow your current IP. Keep the URI in the backend environment.

For a local alternative, start MongoDB with a dedicated data directory and replica set in one terminal, then initialize it once.

```powershell
New-Item -ItemType Directory -Path "$HOME/streakly-db" -Force
mongod --dbpath "$HOME/streakly-db" --replSet rs0 --bind_ip 127.0.0.1
```

```powershell
mongosh --eval 'rs.initiate()'
```

Once MongoDB has a writable primary, run these commands in the first terminal from `Streakly/server`.

```powershell
npm run seed
npm run seed:verify
npm run dev
```

To create synthetic demo data in development, set `DEMO_PASSWORD` locally and run `npm run seed:demo`. This creates six habits and 90 days of activity. The seeded login is `demo@habitforge.example` with the locally configured password.

Leave the backend running. Open a second PowerShell terminal in `Streakly/server`. The first command below moves to the sibling `client` folder. If the terminal opens at the repository root instead, use `Set-Location ./client` for that step.

```powershell
Set-Location ../client
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Confirm that `client/.env` contains `VITE_API_BASE_URL=http://localhost:5000/api`. Run `npm run dev` from `Streakly/client` and open http://localhost:5174. Use the exact frontend origin listed in `CORS_ORIGIN`.

## Verification

Run `npm test` in `server` and `npm run build` in `client`. Tests use disposable MongoDB replica sets and do not require Atlas credentials. The documented local run passed 71 tests with zero failures or skips, and the frontend production build succeeded.

Browser checks used a disposable MongoDB replica set. Atlas connectivity and demo account authentication were verified separately. A browser sign-in from a temporary frontend origin was blocked by CORS, so the full browser flow against Atlas remains unverified.

## Reviewer checklist

These are manual scenarios for independent review. They are not automated test results.

- [ ] Register, sign in, reload and log out. Verify duplicate email rejection.
- [ ] Create daily, weekday and custom habits. Edit and check in.
- [ ] Verify duplicate and off-schedule check-in behavior.
- [ ] Archive, restore and delete habits.
- [ ] Review analytics, heatmap and achievements.
- [ ] Update profile details and change password.
- [ ] Test responsive layouts and direct navigation to application pages.
- [ ] If deployed in future, verify hosted deep links and API connectivity.

## Limitations

Changing a schedule or restoring an archived habit can affect historical eligibility. Analytics reads lifetime history for streak calculations. Large accounts may benefit from pagination and incremental summaries. Bearer tokens are stored in localStorage and are accessible to page scripts. Rate limits are per API process. No hosted deployment is included.

## AI development

The project used Code0 and OpenAI Codex. Code0 reviewed MongoDB schemas, authentication, check-in concurrency and security, and created timezone tests. Codex implemented the migration and independently evaluated recommendations and test results. Genuine supplied Code0 transcripts and the Activity 1 screenshot are in [Code0 evidence](docs/code0-evidence/README.md).
