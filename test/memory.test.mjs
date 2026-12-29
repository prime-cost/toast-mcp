// HTTP mode builds a server per request. Each one has to be released afterwards, or the process runs out of memory.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const PORT = 39217, SECRET = 'test-secret-0123456789';
test('requests do not pile up in memory or add process listeners', { timeout: 60000 }, async () => {
  const child = spawn(process.execPath, ['--expose-gc', 'dist/main.js'], {
    env: { ...process.env, TOAST_MCP_MODE: 'http', PORT: String(PORT), TOAST_MCP_PORT: String(PORT), TOAST_MCP_SECRET: SECRET, TOAST_CLIENT_ID: 'x', TOAST_CLIENT_SECRET: 'x',
      NODE_OPTIONS: '--max-old-space-size=64' }, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; child.stderr.on('data', d => { err += d; });
  try {
    for (let i = 0; i < 100 && !err.includes('listening'); i++) await new Promise(r => setTimeout(r, 50));
    const call = () => fetch(`http://127.0.0.1:${PORT}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${SECRET}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) }).then(async r => { assert.equal(r.status, 200); assert.match(await r.text(), /toast_get_sales_summary/); });
    // with the leak, a 64 MB process dies well before this many
    for (let i = 0; i < 60; i++) await Promise.all(Array.from({ length: 10 }, call));
    assert.equal(child.exitCode, null);
    assert.doesNotMatch(err, /MaxListenersExceeded|heap out of memory/);
  } finally { child.kill(); }
});
