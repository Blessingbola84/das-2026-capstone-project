import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createAppServer } from './http/app.js';
import { Router } from './http/router.js';
import { registerApiRoutes } from './http/routes.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';
import { createSqliteRepository } from './repositories/sqlite.js';
import { createBookingService } from './services/bookingService.js';
import { createEventService } from './services/eventService.js';
import { createAuthService } from './services/authService.js';
import { createCheckinService } from './services/checkinService.js';
import { AUTH_SECRET, DATABASE_PATH, PORT } from './config.js';

export function createTicketingServer({
  repository = createSqliteRepository(),
  paymentGateway = createMockPaymentGateway(),
  authSecret = AUTH_SECRET ?? randomBytes(32).toString('hex'),
  ticketSecret = process.env.TICKET_SIGNING_SECRET,
  publicDir = path.resolve('public'),
  now,
} = {}) {
  const eventService = createEventService({ repository });
  const bookingService = createBookingService({ repository, paymentGateway });
  const authService = createAuthService({ repository, authSecret });
  const checkinService = createCheckinService({ repository, ticketSecret, now });
  const router = registerApiRoutes(new Router(), {
    eventService,
    bookingService,
    authService,
    checkinService,
    authSecret,
    now,
  });
  return createAppServer({ router, publicDir });
}

export function startServer(port = PORT, databasePath = DATABASE_PATH) {
  const repository = createSqliteRepository({ path: databasePath });
  const server = createTicketingServer({ repository });
  server.on('close', () => repository.close());
  server.listen(port, () => {
    console.log(`Event ticketing server listening on port ${port}`);
    console.log(`Data is stored in ${databasePath}`);
    if (!AUTH_SECRET) console.log('AUTH_SECRET is not set: logins end when the server restarts.');
  });

  const shutDown = () => server.close(() => process.exit(0));
  process.once('SIGINT', shutDown);
  process.once('SIGTERM', shutDown);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}
