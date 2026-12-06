import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../src/domain/errors.js';
// Adjust these imports to match your exports in src/services/ and src/http/
import { createAuthService } from '../src/services/authService.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
