# AI development log

Streakly was developed with Code0 and OpenAI Codex. The supplied Code0 transcripts are preserved in [Code0 activity evidence](code0-evidence/README.md). Activity 1 includes the original supplied screenshot. Activity 4 includes copied diff text in its transcript.

## Activity 1 — MongoDB schema design

Code0 reviewed the existing Prisma schema and recommended five Mongoose models, ObjectId references, unique email and compound indexes, timezone-aware calendar handling, scheduling validation and related-document cleanup.

The implementation uses native ObjectIds serialized as string IDs. Check-in dates are stored as YYYY-MM-DD calendar keys. MongoDB unique indexes enforce email, check-in and award uniqueness. Permanent deletion uses explicit transactional cleanup. A separate CUID field and MySQL data migration were not added.

Verified with model validation, index inspection, concurrent duplicate inserts, leap-day validation, catalog upsert tests and the existing analytics and achievement engine tests.

## Activity 2 — Authentication review

Code0 reviewed email uniqueness, password hashing, JWT signing and verification, token invalidation, request validation, rate limits, error handling and test coverage.

The review prompted an explicit HS256 signing algorithm and consistent bcrypt UTF-8 byte limits. The existing atomic password update increments tokenVersion, and authentication checks it on each request. Duplicate email errors map to HTTP 409. Protected routes use the authenticated account ID.

Verified with HTTP integration tests for registration, concurrent duplicate registration, login, invalid credentials, protected requests, profile updates, password changes, old-token rejection, rate limits and response serialization.

## Activity 3 — Check-in concurrency review

Code0 reviewed the unique check-in index, transaction behavior, schedule changes, ownership, deletion cleanup and timezone rules.

The parent habit write remains inside the check-in transaction. It coordinates check-in creation with concurrent deletion or archival. The compound unique index rejects concurrent duplicate check-ins. Permanent deletion removes related check-ins in a transaction; archive preserves history.

Verified with concurrent check-in requests, ownership tests, archive and restore tests, deletion cleanup tests and calendar boundary tests.

## Activity 4 — Calendar test implementation

Code0 created `server/tests/timezone.test.js`. Codex independently checked the expected dates and streak calculations, corrected misleading comments and fixtures, and added a current-day grace-period regression test.

The suite covers timezone conversions, midnight boundaries, daylight-saving transitions, leap years, year boundaries, schedules, streaks and habit activity. Production date and streak functions were unchanged.

Verified by running the timezone test file and the full backend test suite.

## Activity 5 — Final security review

Code0 reviewed application configuration, database initialization, authentication, authorization, query validation, check-ins, analytics, achievements, logging, frontend sessions, testing, seed safety and deployment readiness.

The API rate limiter was extended to authenticated routes. Analytics year and week queries were bounded where possible. A February 30 check-in validation regression test was added. Pagination and cookie-based sessions remain future improvements to avoid changing existing API and session contracts.

Verified with the rate-limit test, date validation tests, concurrent award tests, full backend suite and frontend build.

## Verification

The final recorded local run passed 71 backend tests with zero failures or skips. The Vite production build succeeded. Headless browser checks loaded the main application pages at desktop and mobile widths using synthetic demo data. No hosted deployment was performed.
