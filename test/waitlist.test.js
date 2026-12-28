// Exercises api/waitlist.js against a stubbed fetch — no network, no real GHL calls.
import assert from 'node:assert/strict';
import test from 'node:test';

process.env.GHL_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/test/webhook';

const { default: handler } = await import('../api/waitlist.js');

function mockRes() {
  return {
    statusCode: 0,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}

function mockReq(body, { method = 'POST', ip = '203.0.113.' + Math.random() } = {}) {
  return { method, body, headers: { 'x-forwarded-for': ip }, socket: {} };
}

let captured = [];
globalThis.fetch = async (url, init) => {
  captured.push({ url, init, payload: JSON.parse(init.body) });
  return { ok: true, status: 200, text: async () => '' };
};

test('rejects non-POST', async () => {
  const res = mockRes();
  await handler(mockReq({}, { method: 'GET' }), res);
  assert.equal(res.statusCode, 405);
});

test('rejects a malformed email', async () => {
  const res = mockRes();
  await handler(mockReq({ email: 'not-an-email' }), res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /valid email/i);
});

test('accepts a valid signup and forwards it to GHL', async () => {
  captured = [];
  const res = mockRes();
  await handler(
    mockReq({
      email: '  Founder@Example.COM ',
      name: 'Ada Lovelace',
      attribution: { utm_source: 'linkedin', referrer: 'https://linkedin.com/' }
    }),
    res
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true });
  assert.equal(captured.length, 1);

  const sent = captured[0].payload;
  assert.equal(sent.email, 'founder@example.com', 'email is trimmed and lowercased');
  assert.equal(sent.name, 'Ada Lovelace');
  assert.equal(sent.locationId, 'rEOhehvSrqKntIWlFlWl');
  assert.deepEqual(sent.tags, ['waitlist', 'deliverability-monitor']);
  assert.equal(sent.attribution.utm_source, 'linkedin');
});

test('carries the application answers as tags, fields and a note', async () => {
  captured = [];
  const res = mockRes();
  await handler(
    mockReq({
      email: 'anna@northwindhq.com',
      sends_for: 'clients',
      mailboxes: '100-500',
      sequencer: 'instantly',
      profile: 'linkedin.com/in/anna',
      reason: 'Lost four domains in November.'
    }),
    res
  );
  assert.equal(res.statusCode, 200);
  const sent = captured[0].payload;
  assert.deepEqual(sent.tags, [
    'waitlist', 'deliverability-monitor', 'sends-for-clients', 'mailboxes-100-500', 'sequencer-instantly'
  ]);
  assert.equal(sent.mailboxes, '100 to 500');
  assert.match(sent.note, /Sends for: Clients, as an agency/);
  assert.match(sent.note, /Lost four domains in November\./);
});

test('drops answers that are not on the list', async () => {
  captured = [];
  await handler(
    mockReq({ email: 'x@example.com', mailboxes: 'constructor', sequencer: '<b>', sends_for: { a: 1 } }),
    mockRes()
  );
  const sent = captured[0].payload;
  assert.deepEqual(sent.tags, ['waitlist', 'deliverability-monitor']);
  assert.equal(sent.note, '');
  assert.equal(sent.mailboxes, undefined);
});

test('swallows honeypot submissions without calling GHL', async () => {
  captured = [];
  const res = mockRes();
  await handler(mockReq({ email: 'bot@spam.com', company_website: 'http://spam.biz' }), res);

  assert.equal(res.statusCode, 200);
  assert.equal(captured.length, 0, 'nothing reaches GHL');
});

test('throttles a burst from one IP', async () => {
  const ip = '198.51.100.7';
  let last;
  for (let i = 0; i < 7; i++) {
    last = mockRes();
    await handler(mockReq({ email: `user${i}@example.com` }, { ip }), last);
  }
  assert.equal(last.statusCode, 429);
});

test('surfaces a GHL failure as a 502', async () => {
  globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => 'boom' });
  const res = mockRes();
  await handler(mockReq({ email: 'ok@example.com' }), res);
  assert.equal(res.statusCode, 502);
});

// The contacts API path, used when only GHL_API_TOKEN is set.
async function viaApi(reply, body) {
  const hook = process.env.GHL_WEBHOOK_URL;
  delete process.env.GHL_WEBHOOK_URL;
  process.env.GHL_API_TOKEN = 'test-token';
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return reply(url);
  };
  const res = mockRes();
  try {
    await handler(mockReq(body), res);
  } finally {
    process.env.GHL_WEBHOOK_URL = hook;
    delete process.env.GHL_API_TOKEN;
  }
  return { res, calls };
}
const answer = (status, data) => ({ ok: status < 300, status, text: async () => JSON.stringify(data) });

test('API mode: a new applicant becomes a contact with a note', async () => {
  const { res, calls } = await viaApi(
    () => answer(201, { contact: { id: 'c1' } }),
    { email: 'new@example.com', mailboxes: 'under-20' }
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.map((c) => c.url.split('/contacts/')[1]), ['', 'c1/notes']);
  assert.match(calls[1].body.body, /Mailboxes: Under 20/);
});

test('API mode: an existing contact who applies gets the tags and the note', async () => {
  const { res, calls } = await viaApi(
    (url) => (url.endsWith('/contacts/')
      ? answer(400, { message: 'This location does not allow duplicated contacts.', meta: { contactId: 'c9' } })
      : answer(201, {})),
    { email: 'reader@example.com', sends_for: 'own' }
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.map((c) => c.url.split('/contacts/')[1]), ['', 'c9/tags', 'c9/notes']);
  assert.ok(calls[1].body.tags.includes('sends-for-own'));
});

test('API mode: a failed note does not fail the application', async () => {
  const { res } = await viaApi(
    (url) => (url.endsWith('/contacts/') ? answer(201, { contact: { id: 'c2' } }) : answer(403, {})),
    { email: 'ok2@example.com', mailboxes: '20-100' }
  );
  assert.equal(res.statusCode, 200);
});
