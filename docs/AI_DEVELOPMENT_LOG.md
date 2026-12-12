# AI development log

## Activity 1 — MongoDB schema design

Evidence: [Transcript](code0-evidence/01-schema-design/transcript.txt) · [original screenshot](code0-evidence/01-schema-design/screenshot.png)

The developer reported using the official Frigga Cloud Code0 VS Code extension through OpenRouter and supplied the resulting review. Codex prepared the prompt, independently compared the review with the repository, implemented the models and ran the tests.

### Prompt provided for this activity

Reproduced from the original handoff. The submitted response contains no separate transcript of the input, so any edits made in the extension are unconfirmed.

```text
I am migrating my existing HabitForge full-stack application
from Prisma ORM and MySQL to MongoDB and Mongoose for a
MERN technical assessment.

Please inspect the existing Prisma schema, database
configuration, habit validators, achievement definitions
and check-in service in this workspace.

Help me design the following five Mongoose models:

1. User
2. Habit
3. HabitCheckIn
4. Achievement
5. UserAchievement

Requirements:

- Use JavaScript ES modules and Mongoose 9.
- Preserve the existing Prisma schema's relationships,
  fields, defaults and enums wherever appropriate.
- Use ObjectId references between collections.
- Normalize emails and enforce unique email addresses.
- Exclude password hashes from normal queries and JSON responses.
- Support DAILY, WEEKDAYS and CUSTOM habit frequencies.
- Validate targetDays as unique integers from 0 through 6.
- Prevent duplicate daily check-ins using a compound
  unique index on habitId and checkInDate.
- Prevent duplicate achievement awards using a compound
  unique index on userId and achievementId.
- Recommend appropriate indexes for analytics queries
  and retrieving recent achievements.
- Preserve the existing frontend's string id fields.
- Consider storing checkInDate as a YYYY-MM-DD calendar
  date string to preserve timezone-aware behavior.
- Explain how to safely handle related-document deletion
  because MongoDB does not provide SQL foreign-key cascades.
- Consider tokenVersion for invalidating JWTs after
  password changes.

Please provide:

1. Recommended Mongoose schema implementations.
2. Explanation of each relationship.
3. Recommended indexes and their purpose.
4. Potential migration bugs and edge cases.
5. Suggestions for testing the models independently.
6. Any improvements you recommend over my proposed design.

Keep the implementation clean, practical and suitable
for an intern-level technical assessment.

Do not modify existing files or access environment
credentials. Provide your proposed code and review first.
```

### Review and decisions

The challenge was preserving SQL uniqueness, ownership and date-only semantics in MongoDB. Code0 recommended five linked collections, normalized unique emails, schedule validation, compound uniqueness and explicit cleanup. We accepted these recommendations and indexed user/date, user/archive/creation and recent unlock queries.

- The Prisma schema uses CUIDs. React compares string IDs, so native ObjectIds serialized as strings satisfy the contract without a second key.
- BSON dates represent instants. Store validated YYYY-MM-DD calendar keys and serialize check-ins as the original midnight UTC ISO representation. Keep actual event timestamps as dates.
- The habit validator treats icons as names and colors as hex values. Apply separate rules. Preserve the default target icon, green color, daily schedule and four catalog requirement types.
- Use MongoDB unique indexes for concurrent inserts and native upserts for the catalog. Avoid Prisma skipDuplicates and application locks. Use a fresh database with synthetic data only.
- Archive preserves history. Permanent deletion needs transactional cleanup in the habit service. That behavior remains pending Phase 4 verification.

### Independent verification

From server run `node --test tests/*.test.js src/utils/*.test.js`. At Phase 2, 19 tests passed with zero failures or skips, including 16 existing engine tests. The model suite inspected actual indexes, raced duplicate email, check-in and award inserts, checked JSON fields, rejected invalid schedules and dates, and seeded the eight-item catalog twice. The first shared-process attempt failed during connection teardown. The passing run used Node's default per-file isolation and disposable replica sets. Atlas was not involved.


## Activity 2 — Authentication review

Evidence: [Transcript](code0-evidence/02-authentication/transcript.txt). Screenshot not included in supplied evidence.

The developer supplied the security review. The following is the Codex handoff prompt. The extension input transcript was not supplied separately.

```text
I am developing HabitForge – MERN Edition for a Software
Developer Intern technical assessment.

I have completed the initial migration of my authentication
system from Prisma and MySQL to MongoDB and Mongoose.

Please perform an independent security and code quality
review of the current authentication implementation.

Inspect these workspace files:

server/src/models/User.js
server/src/models/common.js
server/src/services/authService.js
server/src/middleware/auth.js
server/src/middleware/errorHandler.js
server/src/validators/authValidator.js
server/src/routes/authRoutes.js
server/src/config/database.js
server/src/server.js
server/tests/auth.test.js

The application uses:

- Node.js and Express
- MongoDB and Mongoose 9
- bcryptjs for password hashing
- JSON Web Tokens for authentication
- Zod for input validation
- Native MongoDB ObjectIds
- tokenVersion for JWT invalidation after password changes
- Node.js built-in test runner
- An isolated MongoDB replica set for testing

Please review the following areas:

1. User registration and normalized email uniqueness.
2. Duplicate email handling during concurrent requests.
3. Password hashing and bcrypt's 72-byte input limitation.
4. Login and incorrect credential handling.
5. JWT generation, verification and expiration.
6. JWT algorithm restrictions and payload validation.
7. Token invalidation after password changes.
8. Authentication middleware and account existence checks.
9. Profile update authorization and input validation.
10. Password change race conditions.
11. Prevention of password hashes, tokenVersion, _id and
    other internal fields leaking into API responses.
12. MongoDB injection and unsafe query construction.
13. Authentication rate limiting.
14. Centralized error handling and sensitive logging.
15. MongoDB connection and graceful server shutdown.
16. Missing authentication integration tests.

For each finding, provide:

- Severity: Critical, High, Medium or Low.
- Exact affected file and function.
- Explanation of the problem.
- Recommended minimal code changes.
- An independent test to verify the recommendation.

Also identify which parts of the existing implementation
are already correct and should remain unchanged.

Keep recommendations practical for a MERN intern-level
assessment. Avoid unnecessary architectural complexity.

Do not modify files, access actual environment secrets,
connect to external databases or deploy anything.

Provide your review and suggested code changes first.
```

### Independent assessment and outcome

Code0 questioned registration concurrency, revocation, password limits, authorization, logging, shutdown and test coverage. Several findings assumed older code. Codex checked the current implementation and made the following decisions.

- Keep the existing unique normalized email index and numeric 11000 conflict mapping. The HTTP race returned one 201 and one 409.
- Keep the existing JWT version claim, account lookup and atomic password update conditioned on the previous hash. A single document update increments the version together with the password. A separate transaction would add no protection here.
- Keep profile ownership derived from authenticated identity, the JSON field exclusions, restricted error logs and existing signal handlers. Signal delivery was inspected only.
- Explicitly sign with HS256 to match verification. Replace the remaining new-password character maximum with a 72-byte UTF-8 limit. Character counts cannot enforce a byte boundary.
- Extend HTTP coverage for a multibyte password change, expired and wrong-algorithm tokens, serialization and rate limiting. The existing flow also demonstrated old-token rejection after rotation.

Codex implemented the changes and ran the isolated suites with Node's test runner. All 21 tests passed, including the initial Phase 4 habit workflow. This run used disposable MongoDB replica sets.


## Activity 3 — Check-in concurrency review

Evidence: [Transcript](code0-evidence/03-checkin-concurrency/transcript.txt). Screenshot not included in supplied evidence.

The developer supplied Code0's review. This is the handoff prompt, with no independent transcript of edits in the extension.

```text
I am developing HabitForge – MERN Edition for a Software
Developer Intern technical assessment.

I have migrated habit management and daily completion
tracking from Prisma and MySQL to MongoDB and Mongoose.

Please independently review my current implementation
for database consistency, concurrency safety, scheduling
correctness and maintainability.

Inspect these actual workspace files:

server/src/models/Habit.js
server/src/models/HabitCheckIn.js
server/src/services/habitService.js
server/src/services/checkInService.js
server/src/utils/dates.js
server/src/utils/analyticsEngine.js
server/src/validators/habitValidator.js
server/src/routes/habitRoutes.js
server/tests/habits.test.js

The application uses:

- Node.js and Express
- MongoDB and Mongoose 9
- Native MongoDB ObjectIds
- MongoDB replica-set transactions
- A compound unique index on habitId and checkInDate
- YYYY-MM-DD strings representing local calendar dates
- DAILY, WEEKDAYS and CUSTOM schedules
- JWT-authenticated resource ownership
- Node's test runner with isolated MongoDB replica sets

Please evaluate the following areas:

1. Whether the compound unique index correctly prevents
   concurrent duplicate daily check-ins.

2. Whether MongoDB duplicate-key errors are handled
   correctly and return HTTP 409.

3. Whether the transaction used during check-in creation
   correctly coordinates with concurrent habit deletion,
   archival and schedule changes.

4. Whether incrementing the habit's __v field inside the
   check-in transaction is justified or can be simplified
   without introducing orphaned check-ins.

5. Whether permanent habit deletion safely removes related
   check-ins while archiving preserves historical data.

6. Whether users can access, modify, delete or check in
   to another user's habit.

7. Whether invalid MongoDB ObjectIds are handled correctly.

8. Whether DAILY, WEEKDAYS and CUSTOM schedules are
   validated and normalized correctly.

9. Whether partial habit updates preserve existing
   custom targetDays.

10. Whether timezone-aware local calendar dates behave
    correctly near midnight, daylight-saving transitions,
    leap years and year boundaries.

11. Whether undoing a check-in is safe during concurrent
    requests.

12. Whether the current design introduces unnecessary
    database operations, transaction overhead or complexity.

13. Whether the existing integration tests adequately
    demonstrate correctness.

14. Identify any remaining edge cases that should receive
    additional automated tests.

For every finding, provide:

- Severity: Critical, High, Medium or Low.
- Exact file and affected function.
- Explanation of the issue.
- A minimal practical correction.
- An independent test to verify the recommendation.

Please distinguish verified problems from assumptions.
Do not recommend adding functionality that already exists.
Reference the actual implementation when making claims.

Keep the solution suitable for an intern-level MERN
technical assessment and avoid unnecessary overengineering.

Do not modify files, access environment credentials,
connect to external databases or deploy anything.

Provide your independent review and recommendations first.
```

### Decisions and evidence

Code0 recognized the unique index, HTTP conflict mapping and atomic undo. It also suggested dropping the parent write to reduce transaction overhead. We retained the write because a separate read followed by an insert can race with deletion or an archive operation. The child index alone cannot enforce parent existence.

Codex expanded the existing two-request test to four parallel requests and asserted the complete target-day array after switching from custom to daily. The isolated HTTP test observed one 201 and three 409 responses, retained history on archive and found no orphan after racing check-in with deletion. All 21 tests passed. This run did not force every possible interleaving. The suggested timezone boundary coverage is reserved for Activity 4.

## Activity 4 — Code0 wrote the calendar tests

Evidence: [Transcript and copied diff](code0-evidence/04-timezone-testing/transcript.txt). Screenshot not included in supplied evidence.

Code0 created `server/tests/timezone.test.js` under a single-file authorization. The developer shared the edit approval screen and Code0's completion report. The following is the handoff prompt. Any changes in the extension input are unconfirmed.

```text
I am developing HabitForge – MERN Edition for a Software
Developer Intern technical assessment.

I want you to IMPLEMENT an automated test suite directly
in my existing workspace.

This is a controlled code development activity.

You have permission to CREATE ONLY the following file:

server/tests/timezone.test.js

Do not modify any existing application files, existing
tests, dependencies, configuration files or environment
variables.

Before implementing, inspect these files:

server/src/utils/dates.js
server/src/utils/analyticsEngine.js
server/src/utils/analyticsEngine.test.js
server/tests/habits.test.js
server/package.json

My application uses:

- JavaScript ES modules
- Node.js built-in test runner
- node:assert/strict
- IANA timezones
- YYYY-MM-DD local calendar dates
- DAILY, WEEKDAYS and CUSTOM habit schedules
- Timezone-aware streak and analytics calculations

TASK:

Create server/tests/timezone.test.js with meaningful,
deterministic automated tests for the existing date and
analytics utility functions.

Include at least the following test scenarios:

1. Convert a fixed UTC timestamp to Asia/Kolkata when
   the local calendar date is the following day.

2. Convert a fixed UTC timestamp to America/Los_Angeles
   when the local calendar date is the previous day.

3. Verify calendar date conversion immediately before
   and after midnight in Asia/Kolkata.

4. Verify daylight-saving spring-forward behavior
   in America/New_York using fixed timestamps.

5. Verify daylight-saving fall-back behavior
   in America/New_York using fixed timestamps.

6. Verify leap-year handling for February 28,
   February 29 and March 1, 2024.

7. Verify non-leap-year handling for February 28
   and March 1, 2025.

8. Verify calendar date arithmetic across December 31
   and January 1.

9. Verify WEEKDAYS schedules exclude Saturday and Sunday.

10. Verify CUSTOM schedules accept only selected weekdays.

11. Verify that an unscheduled weekend does not break
    an existing weekday habit streak.

12. Verify that a missed scheduled day breaks a streak.

13. Verify that an incomplete current day preserves
    the existing streak under the application's
    current-day grace-period rules.

14. Verify that a habit created near a UTC midnight
    boundary becomes active on the correct local
    calendar date.

Implementation requirements:

- Use the actual exported utility functions.
- Use node:test and node:assert/strict.
- Use JavaScript ES module imports.
- Use fixed timestamps and explicit IANA timezones.
- Write individual descriptive test names.
- Include meaningful assertions with exact expected values.
- Do not use assert.ok(true) or placeholder assertions.
- Do not depend on today's date or the machine's timezone.
- Do not duplicate the production implementation inside tests.
- Do not mock the function being tested.
- Do not connect to MongoDB.
- Do not add new npm dependencies.
- Do not modify production code to make tests pass.
- Do not access .env files or credentials.

Please CREATE the actual test file in my workspace.

If your extension supports running terminal commands,
run only:

cd server
node --test tests/timezone.test.js

Report the actual test results if executed.

If you cannot execute commands, explicitly state that
the tests have not been run.

Explain:

1. What you implemented.
2. Why each test category is important.
3. Any existing bugs or limitations discovered.
4. Any assumptions you made about existing functionality.

No changes outside the single authorized test file.
```

### Verification and revisions

Codex reproduced the original 47 passes (46 subtests and their parent) using `node --test --test-isolation=none tests/timezone.test.js` from server. Code0's expectations were correct but two explanations were inaccurate. Five completed weekdays plus two more after the weekend give seven. The weekend adds zero. In the second fixture Friday was complete, Thursday was missed and Wednesday was never visited.

Codex corrected the comments and boundary fixtures, froze the clock for the current-date assertion and added the incomplete-Friday regression. All 48 tests in that file passed. The production streak algorithms were unchanged.

## Activity 5 — Final independent review

Evidence: [Transcript](code0-evidence/05-security-review/transcript.txt). Screenshot not included in supplied evidence.

The developer provided Code0's final review before the Streakly rebrand. The handoff prompt follows. No separate transcript of changes to the submitted prompt was supplied.

```text
I am completing HabitForge – MERN Edition for a Software
Developer Intern technical assessment at Frigga Cloud Labs.

Please perform a final independent code quality,
maintainability and security review of my actual project.

The application has been migrated from Prisma and MySQL
to MongoDB and Mongoose.

Current technology stack:

- React and Vite
- React Router
- Axios
- Node.js and Express
- MongoDB Atlas
- Mongoose 9
- JWT authentication
- bcryptjs
- Zod validation
- Helmet
- Express Rate Limit
- Node.js built-in test runner
- MongoDB Memory Server

The project currently has 70 passing automated tests.
Both frontend and backend npm audits report zero known
dependency vulnerabilities.

Please independently inspect the current implementation.

Do not rely on assumptions about older versions of
the project or previous Prisma implementations.

Review these areas:

1. Backend architecture and separation of concerns.

2. MongoDB connection management, index initialization,
   startup failures and graceful shutdown.

3. Mongoose schemas, ObjectId serialization, relationships,
   validation and indexes.

4. Authentication, JWT verification, password hashing,
   password updates and token invalidation.

5. Authorization and resource ownership enforcement.

6. Input validation, MongoDB query safety and protection
   against unsafe user-controlled query operators.

7. Daily check-ins, duplicate prevention, transactions
   and related-document cleanup.

8. Timezone correctness, habit scheduling, current streaks,
   longest streaks and calendar-date calculations.

9. Achievement evaluation, duplicate awards and the
   distinction between individual habit streaks and
   Perfect Week eligibility.

10. Analytics performance, repeated database queries,
    unnecessary data loading and scalability.

11. Centralized error handling, sensitive information
    exposure and application logging.

12. CORS, security headers, authentication rate limiting
    and production environment configuration.

13. Frontend API integration, authentication state,
    expired sessions and error handling.

14. Automated test coverage, missing edge cases,
    unreliable assertions and test isolation.

15. Remaining Prisma or MySQL dependencies, obsolete
    code, unused imports and unnecessary complexity.

16. Synthetic demo seeding safety and production
    database protection.

17. Deployment readiness for Vercel, Render and
    MongoDB Atlas.

18. Whether the code is understandable and maintainable
    for a Software Developer Intern technical assessment.

For every finding, provide:

- Severity: Critical, High, Medium or Low.
- Exact affected file and function.
- Relevant code evidence from the actual implementation.
- Explanation of the problem and practical impact.
- Minimal recommended correction.
- Independent verification or test procedure.

Separate your findings into:

A. Must fix before submission.
B. Recommended improvements if time permits.
C. Optional future enhancements.
D. Existing implementations that are already correct.

Important instructions:

- Only report verified findings as confirmed problems.
- Clearly label assumptions and unverified concerns.
- Do not recommend features that already exist.
- Avoid unnecessary architectural complexity.
- Prioritize a functional, secure, tested and maintainable
  application suitable for assessment submission today.
- Do not modify files.
- Do not access actual .env files or credentials.
- Do not connect to external databases.
- Do not deploy, publish or push code.
- Do not claim to have run tests unless actually executed.

Conclude with a prioritized submission-readiness checklist
and the five most important technical concepts I should
understand for an interview about this project.
```

### Decisions and verification

Codex applied the recommendation to extend rate limiting across the API. A test confirms request 181 receives JSON 429 while health checks remain available. Authentication retains its tighter limits. Added sanitized database error reporting and bounded the standalone annual and weekly queries. The existing signal handlers close connections. Transient connection errors can recover without terminating the process.

Retained the parent write for the deletion race described in Activity 3. Model initialization already precedes listening. Existing unique indexes cover normalized email and check-in races. The calendar validator already round-trips the parsed date. Added an explicit February 30 rejection test. UserAchievement has no habitId field, so the proposed index would be inappropriate. The existing concurrent award test checks that only one new award is reported and persisted.

Deferred pagination and cookie authentication to preserve existing response and session contracts. The README describes the tradeoffs. Final local verification passed 71 tests and the Vite build. Codex also verified six authenticated pages at two widths using a disposable database. The new Streakly branding and documentation were implemented by Codex after this review.


The supplied evidence archive contains the genuine Activity 1 screenshot and transcripts for all five activities. Other four activity screenshots were not included. Activity 4 transcript includes copied diff text. It is retained as text, not presented as a screenshot.