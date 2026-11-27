import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';

const valid = { name: 'Jane Smith', email: 'jane@example.com', company: '', message: 'We need a monthly report.', website: '' };
const env = { POSTMARK_SERVER_TOKEN: 'test-token', POSTMARK_FROM_EMAIL: 'verified@example.com', CONTACT_TO_EMAIL: 'recipient@example.com' };

async function withServer(options, run) {
  const server = createApp(options).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

function submit(url, data) {
  return fetch(`${url}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
}

test('sends a valid inquiry through Postmark with a reply-to address', async () => {
  let payload;
  await withServer({ env, send: async (url, options) => {
    assert.equal(url, 'https://api.postmarkapp.com/email');
    assert.equal(options.headers['X-Postmark-Server-Token'], 'test-token');
    payload = JSON.parse(options.body);
    return new Response(JSON.stringify({ ErrorCode: 0 }), { status: 200 });
  } }, async (url) => {
    const response = await submit(url, valid);
    assert.equal(response.status, 200);
    assert.equal(payload.From, 'verified@example.com');
    assert.equal(payload.To, 'recipient@example.com');
    assert.equal(payload.ReplyTo, valid.email);
    assert.match(payload.TextBody, /We need a monthly report\./);
  });
});

test('rejects invalid input and honeypot submissions without sending', async () => {
  await withServer({ env, send: () => { throw new Error('Should not send'); } }, async (url) => {
    for (const data of [{ ...valid, email: 'invalid' }, { ...valid, message: 'short' }, { ...valid, website: 'spam' }, { ...valid, name: 'Jane\nSmith' }]) {
      assert.equal((await submit(url, data)).status, 400);
    }
  });
});

test('reports missing configuration and Postmark failures', async () => {
  await withServer({ env: {} }, async (url) => {
    assert.equal((await submit(url, valid)).status, 503);
  });
  await withServer({ env, send: async () => new Response('{}', { status: 500 }) }, async (url) => {
    assert.equal((await submit(url, valid)).status, 502);
  });
  await withServer({ env, send: async () => new Response(JSON.stringify({ ErrorCode: 300 }), { status: 200 }) }, async (url) => {
    assert.equal((await submit(url, valid)).status, 502);
  });
});
