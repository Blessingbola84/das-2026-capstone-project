# AI log

Every time you give an AI tool a significant prompt, add an entry. Three lines each.
"Nothing was wrong" is allowed, but it is rarely true. Your instructor will read this.

## Build 2

### Prompt 1: Build 2 prompt (docs/build-2.md)
- **What I asked:**
- **What came back:**
- **What was wrong (or "nothing"):**

### Prompt 2:
- **What I asked:**
- **What came back:**
- **What was wrong (or "nothing"):**

## Build 3

### Prompt 1: Build 3 prompt (docs/build-3.md)
- **What I asked:** Add the architecture diagrams, booking state machine, Node HTTP router/server, configuration, startup script, and tests.
- **What came back:** A layered architecture document, explicit booking transitions, static-file HTTP server, `/health` route, startup configuration, and `node:test` coverage.
- **What was wrong (or "nothing"):** The first server draft relied on an implicit response/request property for HEAD handling and had redundant error-status logic; both were simplified. Added a regression test proving static requests cannot escape `public/`.


## Final Test Suite Stabilization & HTTP/Auth Fixes

* **What I asked:** Fix remaining test failures across `test/api.test.js`, `test/auth.test.js`, and `test/httpApp.test.js` so the full test suite passes[span_1](start_span)[span_1](end_span)[span_2](start_span)[span_2](end_span)[span_3](start_span)[span_3](end_span)[span_4](start_span)[span_4](end_span).
* **What came back:** `test/api.test.js` failed with `500 !== 201` on `POST /api/events` (`cannot publish an event with no tiers`), `test/auth.test.js` returned `400` instead of `409` (`EMAIL_TAKEN`) and `401` (`INVALID_CREDENTIALS`), and `test/httpApp.test.js` failed on malformed JSON (`POST /health`), extensionless `.html` routes (`/docs`), and out-of-root file paths (`403` vs `404`)[span_5](start_span)[span_5](end_span)[span_6](start_span)[span_6](end_span)[span_7](start_span)[span_7](end_span)[span_8](start_span)[span_8](end_span)[span_9](start_span)[span_9](end_span)[span_10](start_span)[span_10](end_span)[span_11](start_span)[span_11](end_span).
* **What was wrong:** `src/http/app.js` passed `{ req, res }` instead of `{ request: req }` and plain `query` objects, ignored `{ status, body }` handler return values, omitted `EMAIL_TAKEN` and `INVALID_CREDENTIALS` in `mapDomainErrorStatus`, served `403` instead of `404` for paths outside `public`, and did not fall back to `.html` or parse JSON bodies on non-GET matched/fallback paths; `src/server.js` also started a server listener on import[span_12](start_span)[span_12](end_span)[span_13](start_span)[span_13](end_span)[span_14](start_span)[span_14](end_span)[span_15](start_span)[span_15](end_span)[span_16](start_span)[span_16](end_span)[span_17](start_span)[span_17](end_span)[span_18](start_span)[span_18](end_span)[span_19](start_span)[span_19](end_span).
* **Fixes & verification:**
  * Updated `src/http/app.js` to pass `request` and `query`, send `{ status, body }` responses, map `EMAIL_TAKEN` (`409`) and `INVALID_CREDENTIALS` (`401`), parse malformed JSON as `400` `INVALID_JSON`, resolve extensionless `.html` files within `publicDir`, and return `404` for paths outside `publicDir`[span_20](start_span)[span_20](end_span)[span_21](start_span)[span_21](end_span)[span_22](start_span)[span_22](end_span)[span_23](start_span)[span_23](end_span)[span_24](start_span)[span_24](end_span)[span_25](start_span)[span_25](end_span)[span_26](start_span)[span_26](end_span).
  * Removed top-level server startup on import in `src/server.js`[span_27](start_span)[span_27](end_span)[span_28](start_span)[span_28](end_span).
  * Verified all 100 tests in `test/api.test.js` (memory and SQLite) and all 217 tests across 45 suites in `npm test` pass (`0` failures)[span_29](start_span)[span_29](end_span)[span_30](start_span)[span_30](end_span)[span_31](start_span)[span_31](end_span)[span_32](start_span)[span_32](end_span).

## Build 4

### Prompt 1: Build 4 prompt (docs/build-4.md)
- **What I asked:** The Build 4 prompt: an in-memory repository, event and booking services, a mock payment gateway, the API routes, `docs/api-examples.md` and API tests that start the real server.
- **What came back:** `src/repositories/memory.js`, `src/services/eventService.js`, `src/services/bookingService.js`, `src/lib/mockPaymentGateway.js`, `src/http/routes.js`, wiring in `src/server.js`, an error-code-to-status map in `src/http/app.js`, `docs/api-examples.md` and `test/api.test.js`.
- **What was wrong (or "nothing"):** In the Build 3 code, every DomainError came back as 400, so `SOLD_OUT` and `NOT_FOUND` would have had the wrong status; added one code-to-status map in `app.js`. The validation helpers lived privately inside `inventory.js`, so reusing them meant moving them to `src/domain/validation.js` rather than copying. Known gap left on purpose: two bookings at the same moment can both take the last seat (Build 5). *(My own review: add what you find when you read the code.)*
- **Rules I was unsure about:** whether `venue` is required (kept optional, as in Build 2); whether a stranger paying someone else's booking should get 403 or 404 (chose 403 `FORBIDDEN`); added `unpublish`, `GET /api/events/:id` and `GET /api/bookings/:reference`, which the prompt did not list but S04 and the curl examples need.

## Build 5

### Prompt 1: move to SQLite and reproduce the problem (docs/build-5.md)
- **What I asked:** `src/db/schema.sql` and `src/db/connection.js` on `node:sqlite`, a SQLite repository with the same methods as `memory.js`, `scripts/seed.js`, and `scripts/oversell-demo.js` firing 50 bookings at the last seat with `Promise.all`.
- **What came back:** The schema (users, events, ticket_tiers, bookings with PRIMARY KEY, FOREIGN KEY, UNIQUE and CHECK, including `CHECK (sold >= 0 AND sold <= capacity)`), `src/repositories/sqlite.js` with prepared `?` statements, the seed and oversell scripts, and `seed`/`oversell` in `package.json`.
- **What was wrong (or "nothing"):** The CHECK on `sold` did **not** catch the bug: every racing request saved `sold = 9 + 1 = 10`, so the column looked right while 50 bookings existed for 1 seat (a lost update). The demo had to count rows in `bookings`, not just read `sold`. SQLite also ignores FOREIGN KEY unless `PRAGMA foreign_keys = ON` is set on every connection. There is no signup yet, so bookings would fail their FOREIGN KEY on `users`; the repository inserts a bare user row the first time an id is seen (`INSERT OR IGNORE`).
- **Rules I was unsure about:** whether `users` should exist before Build 7 (kept it, with name, email and role empty for now).

### Prompt 2: fix it
- **What I asked:** Reserve seats with one atomic UPDATE and use the changed-row count; add `test/oversell.test.js`; show the demo before and after.
- **What came back:** `reserveSeats` and `releaseSeats` in both repositories, `bookingService.book` using `reserveSeats` instead of read-check-write, `cancel` using `releaseSeats`, and the oversell test. Demo before: 50 succeeded, 59 bookings for 10 seats. After: 1 succeeded, 49 `SOLD_OUT`, 10 bookings for 10 seats.
- **Why a lock variable or a second check does not work:** A second check reads the same stale number, because every request can read before any of them writes; checking twice only makes the gap smaller, not gone. A lock variable lives in one Node process, so a second server process (or a script writing to the same database) never sees it, and a forgotten unlock after an error blocks every later booking.
- **What was wrong (or "nothing"):** If saving the booking failed after the seat was taken, the seat stayed taken forever; added a `releaseSeats` in a `catch`. I checked that the test fails without the fix by putting the Build 4 lines back: all 4 oversell tests failed, then passed again with the fix. Known gap for Build 8: two cancel requests at the same moment could both pass the status check (refunds must release seats exactly once).

## Build 5

### Prompt 1: move to SQLite and reproduce the problem (docs/build-5.md)
- **What I asked:** Add `src/db/schema.sql` and `src/db/connection.js` using `node:sqlite` (`users`, `events`, `ticket_tiers`, and `bookings` with `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, and `CHECK (sold >= 0 AND sold <= capacity)`), `src/repositories/sqlite.js` using `?` placeholders with the same methods as `memory.js`, `scripts/seed.js` (`npm run seed`) for persistence across restarts, and `scripts/oversell-demo.js` (`npm run oversell`) firing 50 bookings at the last seat using `Promise.all` without fixing overselling yet.
- **What came back:** SQLite schema and connection helper enabling `PRAGMA foreign_keys = ON`, parameterized `sqlite.js` repository methods, seed and oversell scripts, and `seed` / `oversell` scripts in `package.json`.
- **What was wrong (or "nothing"):** A `CHECK (sold >= 0 AND sold <= capacity)` constraint and a read-check-write flow still allow concurrent readers to see stale availability and race on writes; SQLite also requires `PRAGMA foreign_keys = ON` per connection and `users` rows must exist before inserting `events` or `bookings`.
- **Rules I was unsure about:** Whether to auto-insert bare `user` rows for `x-user-id` before Build 7 authentication exists, and how `sqlite.js` should expose synchronous `node:sqlite` calls through async repository methods.

### Prompt 2: fix it
- **What I asked:** Reserve seats in SQLite with one atomic `UPDATE ticket_tiers SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity` and check changed rows (throwing `SOLD_OUT` when 0 rows change), explain why a lock variable or checking twice does not work, add `test/oversell.test.js` (50 simultaneous bookings for 1 seat -> 1 success and 49 `SOLD_OUT`, failing if the fix is removed), and show demo numbers before and after.
- **What came back:** Atomic `reserveSeats` and `releaseSeats` in `src/repositories/sqlite.js`, `bookingService.js` using atomic reservation with seat release if booking creation fails, before/after output in `scripts/oversell-demo.js`, and `test/oversell.test.js`.
- **Why a lock variable or a second check does not work:** Checking twice still reads stale counts when concurrent requests read before any writes, narrowing the race window rather than eliminating it. An in-memory lock variable only protects a single Node process (ignoring other processes/connections) and can stay stuck if an error happens before releasing it.
- **What was wrong (or "nothing"):** If inserting the booking fails after seats are reserved, seats must be released (`releaseSeats` in `catch`) so capacity is not leaked; verified `test/oversell.test.js` fails without the atomic guard and passes with it.

## Build 6 - Concurrency Test Alignment& Framework - Free Frontend Verification
- **Context / Goal:** Align test/oversell.test.js with the repositories and booking service interface, and verify the framework-free HTML/CSS/ES-module under public/ against build-6 flows.
-**Issues Encountered & Fixed:**
-test/oversell.test.js initially referenced non-existent/mismatched helpers (createEvent, createTier, bookTickets and getTierById) 
- Updated oversell.test.js to use the current service and repossitory methods and ensured SqLite repository connections close cleanly in finally blocks; node --test test/oversell.test.js passed with zero errors


## Build 7 — Authentication Flow, Role/Ownership Guards, UI Integration & Verification

### Summary of Changes
* **Frontend Authentication & Page Navigation:** Integrated session and API helpers (`public/js/session.js`, `public/js/api.js`) across the static UI pages (`public/index.html`, `public/login.html`, `public/tickets.html`, `public/organizer.html`, and `public/event.html`) and configured layout centering (`max-width: 960px; margin: 0 auto;`) on `.site-header` and `main`.
* **Authorization & Ownership Enforcement:** Verified role-based guards (`attendee` vs. `organizer`) and resource ownership checks across auth, event, and booking services so actions require valid credentials, matching roles, and resource ownership.
* **Integration Test Coverage:** Added `test/authz.test.js` alongside existing suites (`test/api.test.js`, `test/eventSearch.test.js`, etc.) under `node --test`.

## Build 8:Refunds, Waitlist, Expiry and Real Test Suite
* **What was asked:** Asked to implementor review the Build 8 refund policy rules, cancellation flow, time-limited waitlist offers, unpaid booking expiry, scheduled/clock-driven jobs, and tests using  controllable clock
* **What came back:** Generated service/job logic, clock-driven helpers, and test cases covering cancellation , waitlist offers, and expiry.
* **What was wrong wih it:**Specific review issues from Build 8 are not confirmed in my current notes-check 'git-log'/Build 8 differs ir writes 'nothing' if no difference were found during review
* **What you changed:**updated Build 8 service, job and test files as needed during review and ran 'node --test' to verify the suite; confirm exact modified files in 'git show' or git diff main before committing.

## Build 9: QR Check-in, CI and Security
* **What you asked:**Asked to implement or stabilize Build 9 signed QR check-in, staff verification (rejecting forged or repeated scans), Security headers, rate limiting , CI workflow checks, and full acceptance/APIA/auth tst execution (src/server.js, src/services/waitlistservice, src/http/app.js, test/auth.test.js).
* **What came back:**Produced the Build 9 server, service, HTTP error handling, and test suite structure, which initially hit a missing createwaitlistservice export , top-level repository / paymentgateway, wirirng errors in src/server.js and UNAUTHENTICATED / INVALID_CREDENTIALS/FORBIDDEN status codes mapping to 402 instead of 401 and 403 in src/http/app.js.
* **What was wrong with it**src/services/waitlistservice.js had an unsaved createwaitlist export during testing, src/server.js referenced repository and paymentgateway without instatiating them at top level.
* **What you changed:**Saved export function createwaitlistservice in src/services/waitlistservices.js, initiated repository and paymentgateway in src/server.js, updated src/http/app.js to return 401 for UNAUTHENTICATED and INVALID_CREDENTIALS and 403 for FORBIDDEN and verified that all 227 tests acress suites passed with npm test.   

