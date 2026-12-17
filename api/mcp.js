/**
 * MCP endpoint — Streamable HTTP, stateless.
 *
 * Stateless because this runs as a serverless function: consecutive requests
 * may land on different instances, so a session held in instance memory would
 * be lost the moment it mattered. Omitting sessionIdGenerator puts the SDK in
 * stateless mode, and enableJsonResponse returns a plain JSON body instead of
 * opening an SSE stream — nothing here streams, and a stream would just hold
 * the function open and bill for the wait.
 *
 * A fresh server and transport are built per request and closed afterwards,
 * which is the SDK's documented stateless pattern. Construction is cheap; the
 * tools hold no state between calls.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createResolver } from './_lib/resolver.js';
import { registerTools } from './_lib/tools.js';

const SERVER_INFO = {
  name: 'deliverability-monitor',
  title: 'Deliverability Monitor',
  version: '0.1.0',
};

const INSTRUCTIONS = `Read-only email deliverability checks against public DNS.

Use check_domain_auth first for any general question about whether a domain is
set up correctly or why its mail lands in spam — it covers SPF, DKIM, DMARC and
MX in one call and grades the result. Reach for the single-record tools when the
question is already narrowed to one mechanism.

Two things to carry into any answer you give from these tools:
- Correct authentication does not guarantee inbox placement. It removes one
  reason to reject a message; sending reputation and content decide the rest.
- A "not listed" blocklist result covers only the zones that actually answered.
  Zones that refused the query are reported separately and are unknown, not
  clean.`;

export function buildServer(resolver) {
  const server = new McpServer(SERVER_INFO, {
    capabilities: { tools: {} },
    instructions: INSTRUCTIONS,
  });
  registerTools(server, resolver);
  return server;
}

function applyCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'content-type, accept, mcp-protocol-version, mcp-session-id');
  res.setHeader('Access-Control-Expose-Headers', 'mcp-protocol-version, mcp-session-id');
}

/**
 * Plain Node response helpers rather than res.status().json(). Those are
 * Vercel/Express sugar and are absent on a bare http.ServerResponse, so using
 * them would make this handler work only on Vercel — and make it untestable
 * against a real HTTP server.
 */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

export default async function handler(req, res) {
  applyCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Stateless mode has no server-initiated stream to attach to, so the GET
  // and DELETE halves of Streamable HTTP do not apply here. Answer with the
  // JSON-RPC shape a client expects rather than bare HTML.
  if (req.method !== 'POST') {
    sendJson(res, 405, {
      jsonrpc: '2.0',
      error: { code: -32000, message: 'This MCP endpoint is stateless; use POST.' },
      id: null,
    });
    return;
  }

  const server = buildServer(createResolver());
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  // Close the transport when the response finishes, whichever way it finishes,
  // so an aborted client connection cannot leak it.
  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP request failed', err);
    if (!res.headersSent) {
      sendJson(res, 500, {
        jsonrpc: '2.0',
        error: { code: -32603, message: 'Internal server error' },
        id: null,
      });
    }
  }
}
