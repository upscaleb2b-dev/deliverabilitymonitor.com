/**
 * End-to-end over real HTTP against the exported Vercel handler.
 *
 * initialize and tools/list need no DNS, so they run fully here — and they are
 * exactly what a directory reviewer's client does on first contact. Tool calls
 * that hit DNS are covered in mcp.test.js with a stubbed resolver instead.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

import handler from '../api/mcp.js';

const PROTOCOL_VERSION = '2025-06-18';

async function withServer(run) {
  const server = createServer((req, res) => {
    handler(req, res).catch((err) => {
      if (!res.headersSent) res.writeHead(500).end(String(err));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await run(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function rpc(base, body, extraHeaders = {}) {
  return fetch(base, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // Streamable HTTP requires the client to accept both.
      accept: 'application/json, text/event-stream',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

const INITIALIZE = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: 'http-test', version: '1.0.0' },
  },
};

test('initialize over HTTP returns server info and capabilities', async () => {
  await withServer(async (base) => {
    const res = await rpc(base, INITIALIZE);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/json/);

    const body = await res.json();
    assert.equal(body.jsonrpc, '2.0');
    assert.equal(body.id, 1);
    assert.equal(body.result.serverInfo.name, 'deliverability-monitor');
    assert.ok(body.result.capabilities.tools, 'tools capability must be advertised');
    assert.match(body.result.instructions, /check_domain_auth first/);
  });
});

test('tools/list over HTTP returns the full annotated tool set', async () => {
  await withServer(async (base) => {
    // Stateless: each POST stands alone, so tools/list needs no prior session.
    const res = await rpc(base, {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    }, { 'mcp-protocol-version': PROTOCOL_VERSION });

    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.result.tools.length, 6);
    for (const tool of body.result.tools) {
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.destructiveHint, false);
    }
  });
});

test('GET is refused with a JSON-RPC error, not an HTML page', async () => {
  await withServer(async (base) => {
    const res = await fetch(base, { method: 'GET' });
    assert.equal(res.status, 405);
    const body = await res.json();
    assert.equal(body.jsonrpc, '2.0');
    assert.match(body.error.message, /stateless/);
  });
});

test('CORS preflight is answered', async () => {
  await withServer(async (base) => {
    const res = await fetch(base, { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), '*');
    assert.match(res.headers.get('access-control-allow-methods') || '', /POST/);
  });
});

/**
 * The resolver's real DoH code — URL building, the dns-json Accept header,
 * RCODE handling and TXT de-chunking — otherwise never runs in tests, because
 * this container has no DNS egress. Intercepting only the DoH host exercises
 * all of it while leaving the test's own HTTP calls alone.
 */
test('a tool call drives the real DoH resolver path end to end', async () => {
  const realFetch = globalThis.fetch;
  const zone = {
    'spf.test|TXT': [{ type: 16, data: '"v=spf1 ip4:198.51.100.0/24 " "-all"' }],
  };
  const seen = [];

  globalThis.fetch = async (url, init) => {
    const href = typeof url === 'string' ? url : url.url;
    if (!href.includes('cloudflare-dns.com')) return realFetch(url, init);

    const parsed = new URL(href);
    const name = parsed.searchParams.get('name');
    const type = parsed.searchParams.get('type');
    seen.push({ name, type, accept: init?.headers?.accept });

    const answers = zone[`${name}|${type}`];
    return new Response(
      JSON.stringify(answers ? { Status: 0, Answer: answers } : { Status: 3 }),
      { status: 200, headers: { 'content-type': 'application/dns-json' } },
    );
  };

  try {
    await withServer(async (base) => {
      const res = await rpc(base, {
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: { name: 'check_spf', arguments: { domain: 'spf.test' } },
      }, { 'mcp-protocol-version': PROTOCOL_VERSION });

      assert.equal(res.status, 200);
      const body = await res.json();
      const out = body.result.content.map((c) => c.text).join('\n');

      assert.match(out, /\[PASS\]/);
      // Proves the two TXT chunks were joined with no separator.
      assert.match(out, /v=spf1 ip4:198\.51\.100\.0\/24 -all/);
      assert.match(out, /Lookups: 0 of 10/);
    });

    assert.ok(seen.length > 0, 'the resolver should have issued a DoH query');
    assert.equal(seen[0].name, 'spf.test');
    assert.equal(seen[0].type, 'TXT');
    assert.equal(seen[0].accept, 'application/dns-json');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('an NXDOMAIN from the resolver reads as "no record", not an error', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const href = typeof url === 'string' ? url : url.url;
    if (!href.includes('cloudflare-dns.com')) return realFetch(url, init);
    return new Response(JSON.stringify({ Status: 3 }), { status: 200 });
  };
  try {
    await withServer(async (base) => {
      const res = await rpc(base, {
        jsonrpc: '2.0',
        id: 10,
        method: 'tools/call',
        params: { name: 'check_spf', arguments: { domain: 'gone.test' } },
      }, { 'mcp-protocol-version': PROTOCOL_VERSION });
      const body = await res.json();
      assert.notEqual(body.result.isError, true);
      assert.match(body.result.content[0].text, /No SPF record/);
    });
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a malformed JSON body does not crash the function', async () => {
  await withServer(async (base) => {
    const res = await fetch(base, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: '{ not json',
    });
    assert.ok(res.status >= 400 && res.status < 500, `expected a 4xx, got ${res.status}`);
  });
});
