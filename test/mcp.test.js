/**
 * Protocol-level tests: a real MCP Client talks to the real server over an
 * in-memory transport pair, so initialize, tools/list and tools/call all go
 * through the SDK exactly as they would over HTTP. Only DNS is stubbed.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { buildServer } from '../api/mcp.js';
import { TOOL_NAMES } from '../api/_lib/tools.js';
import { stubResolver, HEALTHY_ZONE, OVER_LIMIT_ZONE } from './stub-resolver.js';

async function connect(zone) {
  const server = buildServer(stubResolver(zone));
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, server, close: () => Promise.all([client.close(), server.close()]) };
}

function textOf(result) {
  return result.content.map((c) => c.text).join('\n');
}

test('the server advertises exactly the expected tools', async () => {
  const { client, close } = await connect(HEALTHY_ZONE);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [...TOOL_NAMES].sort());
  await close();
});

test('every tool is annotated read-only and non-destructive', async () => {
  // Anthropic's connector review checks these. A server that only reads is a
  // materially easier review, and the annotations are how that is declared.
  const { client, close } = await connect(HEALTHY_ZONE);
  const { tools } = await client.listTools();
  for (const tool of tools) {
    assert.equal(tool.annotations?.readOnlyHint, true, `${tool.name} must be readOnlyHint`);
    assert.equal(tool.annotations?.destructiveHint, false, `${tool.name} must not be destructive`);
    assert.ok(tool.title, `${tool.name} needs a human-readable title`);
    assert.ok(tool.description && tool.description.length > 60, `${tool.name} needs a real description`);
    assert.equal(tool.inputSchema.type, 'object');
  }
  await close();
});

test('the server sends usage instructions on initialize', async () => {
  const { client, close } = await connect(HEALTHY_ZONE);
  const instructions = client.getInstructions();
  assert.ok(instructions, 'expected server instructions');
  assert.match(instructions, /check_domain_auth first/);
  // The honesty guardrails must reach the model, not just the docs.
  assert.match(instructions, /does not guarantee inbox placement/);
  assert.match(instructions, /unknown, not\s+clean/);
  await close();
});

test('check_domain_auth grades a healthy domain and reports each mechanism', async () => {
  const { client, close } = await connect(HEALTHY_ZONE);
  const res = await client.callTool({
    name: 'check_domain_auth',
    arguments: { domain: 'good.test', dkim_selectors: ['google'] },
  });
  const out = textOf(res);
  assert.match(out, /grade A/);
  assert.match(out, /\[PASS\] SPF/);
  assert.match(out, /\[PASS\] DKIM/);
  assert.match(out, /\[PASS\] DMARC/);
  assert.match(out, /\[PASS\] MX/);
  assert.match(out, /Google Workspace/);
  assert.match(out, /does not guarantee inbox placement/);
  await close();
});

test('check_domain_auth accepts an email address or URL as the domain', async () => {
  const { client, close } = await connect(HEALTHY_ZONE);
  for (const domain of ['sales@good.test', 'https://good.test/pricing']) {
    const out = textOf(await client.callTool({
      name: 'check_domain_auth',
      arguments: { domain, dkim_selectors: ['google'] },
    }));
    assert.match(out, /for good\.test/, `failed to extract domain from ${domain}`);
  }
  await close();
});

test('check_spf surfaces an over-limit record through the tool layer', async () => {
  const { client, close } = await connect(OVER_LIMIT_ZONE);
  const out = textOf(await client.callTool({ name: 'check_spf', arguments: { domain: 'bloated.test' } }));
  assert.match(out, /\[FAIL\]/);
  assert.match(out, /OVER LIMIT/);
  assert.match(out, /Expanded through/);
  await close();
});

test('a malformed domain is returned as a tool error, not a crash', async () => {
  const { client, close } = await connect(HEALTHY_ZONE);
  const res = await client.callTool({ name: 'check_spf', arguments: { domain: 'not a domain' } });
  assert.equal(res.isError, true);
  assert.match(textOf(res), /not a usable domain name/);
  await close();
});

test('an unknown domain reports missing records rather than failing the call', async () => {
  const { client, close } = await connect({});
  const res = await client.callTool({ name: 'check_domain_auth', arguments: { domain: 'absent.test' } });
  assert.notEqual(res.isError, true);
  const out = textOf(res);
  assert.match(out, /grade F/);
  assert.match(out, /No SPF record/);
  await close();
});

test('check_blocklists reports refused zones as unchecked rather than clean', async () => {
  const { client, close } = await connect({
    a: {
      'grey.test.dbl.spamhaus.org': '127.255.255.254',
      'grey.test.multi.surbl.org': '127.255.255.254',
    },
  });
  const out = textOf(await client.callTool({ name: 'check_blocklists', arguments: { domain: 'grey.test' } }));
  assert.match(out, /could not be checked/);
  assert.match(out, /not evidence of being clean/);
  assert.doesNotMatch(out, /\[PASS\]/);
  await close();
});

test('check_blocklists can walk MX hosts to their IPs', async () => {
  const { client, close } = await connect({
    mx: { 'mxy.test': [{ preference: 10, exchange: 'mail.mxy.test' }] },
    a: { 'mail.mxy.test': '192.0.2.10' },
  });
  const out = textOf(await client.callTool({
    name: 'check_blocklists',
    arguments: { domain: 'mxy.test', include_mail_server_ips: true },
  }));
  assert.match(out, /mail\.mxy\.test \(192\.0\.2\.10\)/);
  await close();
});

test('calling an unknown tool comes back as a tool error', async () => {
  // MCP reports an unknown tool as an error *result* rather than a transport
  // rejection, so the model can see and recover from it.
  const { client, close } = await connect(HEALTHY_ZONE);
  const res = await client.callTool({ name: 'delete_everything', arguments: {} });
  assert.equal(res.isError, true);
  assert.match(textOf(res), /not found/);
  await close();
});

test('a tool call missing its required argument is rejected', async () => {
  const { client, close } = await connect(HEALTHY_ZONE);
  const res = await client.callTool({ name: 'check_spf', arguments: {} });
  assert.equal(res.isError, true);
  await close();
});
