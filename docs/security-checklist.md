# Security Checklist (Build 9)

## What We Protect and How

1. **Ticket Authenticity & Minimal Payload (`src/lib/ticketToken.js`)**
   - Signed with HMAC-SHA256 using `node:crypto` and verified with `crypto.timingSafeEqual`.
   - Payload includes only the booking reference (`ref`) and issued-at timestamp (`iat`)—never attendee names, emails, or PII.
   - Uses a dedicated secret (`TICKET_SECRET`) separate from `AUTH_SECRET`, with no production fallback default.

2. **Door Check-In Integrity & Concurrency (`src/services/checkinService.js`, `src/repositories/sqlite.js`)**
   - Restricted to `staff` role on `POST /api/checkin`.
   - Rejects forged/edited tokens (`INVALID_TICKET`), wrong-event scans (`WRONG_EVENT`), cancelled/refunded/unpaid bookings (`INVALID_STATE`), and already-scanned tickets (`DUPLICATE_SCAN`, including the first scan timestamp).
   - Uses a single atomic `UPDATE bookings SET status = 'checked_in', checked_in_at = ? WHERE reference = ? AND status = 'paid' AND checked_in_at IS NULL` so simultaneous scans admit at most one ticket.

3. **Authentication, Password Storage & Authorization (`src/services/authService.js`, `src/http/guards.js`)**
   - Passwords hashed with salted `scrypt` and verified in constant time; generic `INVALID_CREDENTIALS` error for unknown emails and wrong passwords.
   - Role and resource ownership checked on every protected endpoint on the server.

4. **HTTP Security Headers & Rate Limiting (`src/http/securityHeaders.js`, `src/lib/rateLimit.js`)**
   - Sets `Content-Security-Policy` with no inline scripts (`script-src 'self'`), `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.
   - Rate-limits login and check-in attempts per IP address (`429 RATE_LIMITED`).

5. **Secrets & Continuous Integration (`.env.example`, `.github/workflows/ci.yml`)**
   - No real secrets committed to Git; `.env.example` documents required environment variables.
   - GitHub Actions runs `npm test` on Node 22 on every push and pull request.
