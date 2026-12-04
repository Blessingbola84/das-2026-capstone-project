import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  BOOKING_STATES,
  canTransition,
  assertTransition,
} from '../src/domain/bookingStateMachine.js';
import { DomainError } from '../src/domain/errors.js';
import { Router } from '../src/http/router.js';
import { createApp } from '../src/http/app.js';

test('booking state machine allows valid transitions and blocks invalid ones', () => {
  const allowed = new Set([
    'pending->paid',
    'pending->cancelled',
    'paid->checked_in',
    'paid->refunded',
    'paid->cancelled',
  ]);

  for (const from of BOOKING_STATES) {
    for (const to of BOOKING_STATES) {
      const key = `${from}->${to}`;
      const expected = allowed.has(key);
      assert.equal(canTransition(from, to), expected, `Expected canTransition(${key}) === ${expected}`);

      if (expected) {
        assert.equal(assertTransition(from, to), true);
      } else {
        assert.throws(
          () => assertTransition(from, to),
          (err) => err instanceof DomainError && err.code === 'INVALID_TRANSITION'
        );
      }
    }
  }
});

test('router matches static and parameterized routes', () => {
  const router = new Router();
  const fn = () => {};
  router.get('/events/:id/tiers/:tierId', fn);

  const match = router.match('GET', '/events/evt-123/tiers/vip');
  assert.ok(match);
  assert.equal(match.handler, fn);
  assert.deepEqual(match.params, { id: 'evt-123', tierId: 'vip' });
  assert.equal(router.match('POST', '/events/evt-123/tiers/vip'), null);
});

test('HTTP server responds to GET /health, handles errors, and blocks path traversal', async () => {
  const tmpPublic = await fs.mkdtemp(path.join(os.tmpdir(), 'build3-public-'));
  await fs.writeFile(path.join(tmpPublic, 'hello.txt'), 'hello world');

  const router = new Router();
  router.post('/echo', async ({ body, res }) => {
    const payload = JSON.stringify({ echoed: body });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(payload);
  });

  const server = createApp({ router, publicDir: tmpPublic });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok' });

    const api404 = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(api404.status, 404);
    const api404Body = await api404.json();
    assert.equal(typeof api404Body.error?.code, 'string');
    assert.equal(typeof api404Body.error?.message, 'string');

    const badJsonRes = await fetch(`${baseUrl}/echo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not valid json',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonBody = await badJsonRes.json();
    assert.equal(typeof badJsonBody.error?.code, 'string');
    assert.equal(typeof badJsonBody.error?.message, 'string');

    const okFileRes = await fetch(`${baseUrl}/hello.txt`);
    assert.equal(okFileRes.status, 200);
    assert.equal(await okFileRes.text(), 'hello world');

    const traversalRes = await new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/../../etc/passwd',
          method: 'GET',
        },
        resolve
      );
      req.on('error', reject);
      req.end();
    });
    traversalRes.resume();
    assert.notEqual(traversalRes.statusCode, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpPublic, { recursive: true, force: true });
  }
});
