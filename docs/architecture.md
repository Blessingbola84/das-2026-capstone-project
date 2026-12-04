# Build 3 architecture

## Layers

```mermaid
flowchart TD
  HTTP["HTTP Layer (src/http/router.js, src/http/app.js, src/server.js)"] --> Services["Services (future builds)"]
  Services --> Rules["Domain Rules & State Machine (src/domain/*)"]
  Services --> Repos["Repositories / Data Access (future builds)"]
  Repos --> Store["Data Store (in-memory / SQLite)"]

 HTTP Layer: It may parse incoming requests, route matched paths, enforce path safety for static files, map errors to HTTP status codes without leaking stack traces, and send JSON or file responses, and it may not contain domain or booking business rules.

​Services: It may coordinate use cases, repository calls, and domain rules/state transitions, and it may not expose raw HTTP request/response objects or bypass domain rules.

​Domain Rules & State Machine: It may validate inputs, enforce invariants, and evaluate or assert state transitions as pure/deterministic logic using DomainError, and it may not perform HTTP I/O, file I/O, or direct database calls. 

​Repositories / Data Access: It may read and persist domain entities against the backing store, and it may not decide business eligibility rules or call upward into services or HTTP handlers.



## Data model

erDiagram
  USERS {
    string id PK
    string email UK
    string name
    string role
  }
  EVENTS {
    string id PK
    string organizerId FK
    string title
    string city
    string venue
    string startsAt
    string status
  }
  TICKET_TIERS {
    string id PK
    string eventId FK
    string name
    int priceCents
    int capacity
    int sold
  }
  BOOKINGS {
    string id PK
    string reference UK
    string userId FK
    string tierId FK
    int quantity
    int amountCents
    string status
    string createdAt
  }

  USERS ||--o{ EVENTS : organizes
  EVENTS ||--|{ TICKET_TIERS : has
  USERS ||--o{ BOOKINGS : makes
  TICKET_TIERS ||--o{ BOOKINGS : reserves


## Booking life cycle

stateDiagram-v2
  [*] --> pending
  pending --> paid
  pending --> cancelled
  paid --> checked_in
  paid --> refunded
  paid --> cancelled
  cancelled --> [*]
  refunded --> [*]
  checked_in --> [*]

---

### 2. `src/domain/bookingStateMachine.js`

Your existing `src/domain/bookingStateMachine.js` already defines `BOOKING_STATES`, `BOOKING_TRANSITIONS`, `canTransition`, and `assertTransition`, throwing `new DomainError('INVALID_TRANSITION', ...)` when a move is disallowed, and keeping `cancelled`, `refunded`, and `checked_in` with `[]` (no outgoing moves)[span_0](start_span)[span_0](end_span). Keep that file intact.

---

### 3. `src/http/router.js` and `src/http/app.js`

#### `src/http/router.js`
```js
function normalizePath(pathname) {
  if (!pathname || pathname === '/') return '/';
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

function splitSegments(pathname) {
  const normalized = normalizePath(pathname);
  if (normalized === '/') return [];
  return normalized.split('/').filter(Boolean);
}

export class Router {
  #routes = [];

  add(method, pattern, handler) {
    const upperMethod = method.toUpperCase();
    const segments = splitSegments(pattern);
    this.#routes.push({ method: upperMethod, pattern, segments, handler });
    return this;
  }

  get(pattern, handler) {
    return this.add('GET', pattern, handler);
  }

  post(pattern, handler) {
    return this.add('POST', pattern, handler);
  }

  put(pattern, handler) {
    return this.add('PUT', pattern, handler);
  }

  patch(pattern, handler) {
    return this.add('PATCH', pattern, handler);
  }

  delete(pattern, handler) {
    return this.add('DELETE', pattern, handler);
  }

  match(method, pathname) {
    const reqMethod = method.toUpperCase();
    const reqSegments = splitSegments(pathname);

    for (const route of this.#routes) {
      if (route.method !== reqMethod) continue;
      if (route.segments.length !== reqSegments.length) continue;

      const params = {};
      let matched = true;

      for (let i = 0; i < route.segments.length; i += 1) {
        const routeSeg = route.segments[i];
        const reqSeg = reqSegments[i];

        if (routeSeg.startsWith(':')) {
          const paramName = routeSeg.slice(1);
          params[paramName] = decodeURIComponent(reqSeg);
        } else if (routeSeg !== reqSeg) {
          matched = false;
          break;
        }
      }

      if (matched) {
        return { handler: route.handler, params };
      }
    }

    return null;
  }
}
