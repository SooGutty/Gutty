import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../server.js';
import { createAdminVerifier } from '../server/admin-auth.js';
import { createIngestionLimit, createTableStore, reportingDate, validRange } from '../server/analytics.js';

const tenant = '11111111-1111-4111-8111-111111111111';
const client = '22222222-2222-4222-8222-222222222222';
const admin = '33333333-3333-4333-8333-333333333333';
const authEnv = { ADMIN_TENANT_ID: tenant, ADMIN_CLIENT_ID: client, ADMIN_OBJECT_ID: admin };

async function withServer(options, run) {
  const server = createApp(options).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}

test('reporting dates follow Toronto including daylight saving time', () => {
  assert.equal(reportingDate(new Date('2026-03-08T04:30:00Z')), '2026-03-07');
  assert.equal(reportingDate(new Date('2026-07-01T04:30:00Z')), '2026-07-01');
  assert.equal(validRange('2026-02-29', '2026-03-01'), false);
  assert.equal(validRange('2025-01-01', '2026-01-02'), false);
  assert.equal(validRange('2025-01-01', '2026-01-01'), true);
});

test('table updates retry conflicts with ETags and preserve other counters', async () => {
  let entity = { partitionKey: '2026-03', rowKey: '2026-03-07', page_view: 4, booking_click: 2, etag: 'a' };
  let attempts = 0;
  const store = createTableStore({
    async getEntity() { return { ...entity }; },
    async updateEntity(update, mode, options) {
      assert.equal(mode, 'Merge');
      assert.equal(options.etag, entity.etag);
      if (attempts++ === 0) { entity = { ...entity, page_view: 5, etag: 'b' }; throw { statusCode: 412 }; }
      entity = { ...entity, ...update };
    },
  });
  await store.increment('page_view', '2026-03-07');
  assert.equal(entity.page_view, 6);
  assert.equal(entity.booking_click, 2);
  assert.equal(attempts, 2);
});

test('table creates new counters and retries a concurrent create', async () => {
  let entity;
  const store = createTableStore({
    async getEntity() { if (!entity) throw { statusCode: 404 }; return { ...entity }; },
    async createEntity() { entity = { page_view: 1, etag: 'a' }; throw { statusCode: 409 }; },
    async updateEntity(update) { entity = { ...entity, ...update }; },
  });
  await store.increment('page_view', '2026-01-01');
  assert.equal(entity.page_view, 2);
});

test('table queries every month in range and returns only aggregate fields', async () => {
  const filters = [];
  const store = createTableStore({
    async *listEntities({ queryOptions }) {
      filters.push(queryOptions.filter);
      if (filters.length === 1) yield { rowKey: '2025-12-31', page_view: 3, privateField: 'ignored' };
      else yield { rowKey: '2026-01-01', booking_click: 1 };
    },
  });
  const days = await store.query('2025-12-31', '2026-01-01');
  assert.equal(filters.length, 2);
  assert.match(filters[0], /2025-12/);
  assert.match(filters[1], /2026-01/);
  assert.equal(days[0].page_view, 3);
  assert.equal(days[1].booking_click, 1);
  assert.equal(days[0].privateField, undefined);
  assert.equal(days[1].page_view, 0);
});

test('collection validates events, enforces limits, and reports storage failures', async () => {
  const seen = [];
  const store = { increment: async (event) => { if (event === 'booking_click') throw new Error('offline'); seen.push(event); } };
  await withServer({ store, verifyAdmin: async () => false }, async (url) => {
    const send = (body) => fetch(`${url}/api/analytics`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    assert.equal((await send({ event: 'page_view', email: 'not allowed' })).status, 400);
    assert.equal((await send({ event: 'page_view' })).status, 204);
    assert.deepEqual(seen, ['page_view']);
    assert.equal((await send({ event: 'booking_click' })).status, 503);
  });
  const limit = createIngestionLimit();
  for (let i = 0; i < 10; i++) assert.equal(limit.acquire(), true);
  assert.equal(limit.acquire(), false);
  limit.release();
  assert.equal(limit.acquire(), true);
});

test('admin requires a valid signed token for the exact tenant, audience and administrator', async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk = { ...await exportJWK(publicKey), kid: 'test' };
  const verifyAdmin = createAdminVerifier(authEnv, createLocalJWKSet({ keys: [jwk] }));
  const token = (overrides = {}) => new SignJWT({ tid: tenant, oid: admin, ...overrides })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' }).setIssuer(`https://login.microsoftonline.com/${tenant}/v2.0`)
    .setAudience(client).setIssuedAt().setExpirationTime('5m').sign(privateKey);
  const store = { query: async () => [{ date: '2026-01-01', page_view: 2 }] };
  await withServer({ store, verifyAdmin }, async (url) => {
    const endpoint = `${url}/api/admin/analytics?from=2026-01-01&to=2026-01-02`;
    assert.equal((await fetch(endpoint, { headers: { 'x-ms-client-principal': 'forged' } })).status, 401);
    assert.equal((await fetch(endpoint, { headers: { 'x-ms-token-aad-id-token': 'forged' } })).status, 401);
    const wrongUser = await fetch(endpoint, { headers: { 'x-ms-token-aad-id-token': await token({ oid: tenant }) } });
    assert.equal(wrongUser.status, 403);
    assert.match((await wrongUser.json()).error, /not authorized/);
    assert.equal((await fetch(endpoint, { headers: { 'x-ms-token-aad-id-token': await token({ tid: admin }) } })).status, 403);
    const missingToken = await fetch(endpoint, { headers: { 'x-ms-client-principal': 'present' } });
    assert.equal(missingToken.status, 401);
    assert.match((await missingToken.json()).error, /token store/);
    const wrongAudience = await new SignJWT({ tid: tenant, oid: admin }).setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer(`https://login.microsoftonline.com/${tenant}/v2.0`).setAudience(admin).setIssuedAt().setExpirationTime('5m').sign(privateKey);
    assert.equal((await fetch(endpoint, { headers: { 'x-ms-token-aad-id-token': wrongAudience } })).status, 401);
    const expired = await new SignJWT({ tid: tenant, oid: admin }).setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer(`https://login.microsoftonline.com/${tenant}/v2.0`).setAudience(client).setIssuedAt().setExpirationTime('1 second ago').sign(privateKey);
    assert.equal((await fetch(endpoint, { headers: { 'x-ms-token-aad-id-token': expired } })).status, 401);
    const response = await fetch(endpoint, { headers: { 'x-ms-token-aad-id-token': await token() } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await response.json()).days, [{ date: '2026-01-01', page_view: 2 }]);
    assert.equal((await fetch(`${url}/api/admin/analytics?from=invalid&to=2026-01-02`, { headers: { 'x-ms-token-aad-id-token': await token() } })).status, 400);
  });
  assert.equal(await createAdminVerifier({})(await token()), 'misconfigured');
});
