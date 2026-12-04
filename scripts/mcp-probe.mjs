// Checks that each MCP server in .kiro/settings/mcp.json starts (or answers, for URL servers) and
// lists its tools, using the MCP JSON-RPC handshake (initialize, initialized, tools/list).
//   node scripts/mcp-probe.mjs  -> prints one line per server and writes logs/mcp-probe.json
// A pass means "the server answers outside Kiro"; whether Kiro has connected it is shown in Kiro's MCP panel.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(readFileSync(path.join(root, '.kiro', 'settings', 'mcp.json'), 'utf8')).mcpServers;
const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'entropy-mcp-probe', version: '1' } } };
const list = { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} };

function probeStdio(server) {
  return new Promise((resolve) => {
    const child = spawn(server.command, server.args ?? [], { cwd: root, shell: process.platform === 'win32', stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ...(server.env ?? {}) } });
    let buffer = '';
    let stderr = '';
    const timer = setTimeout(() => finish({ ok: false, error: `timeout; stderr: ${stderr.slice(-300)}` }), 90_000);
    const finish = (result) => {
      clearTimeout(timer);
      child.kill();
      resolve(result);
    };
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => finish({ ok: false, error: e.message }));
    child.stdout.on('data', (d) => {
      buffer += d;
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith('{')) continue;
        const msg = JSON.parse(line);
        if (msg.id === 1) {
          child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
          child.stdin.write(`${JSON.stringify(list)}\n`);
        }
        if (msg.id === 2) finish({ ok: !msg.error, tools: (msg.result?.tools ?? []).map((t) => t.name), error: msg.error?.message });
      }
    });
    child.stdin.write(`${JSON.stringify(init)}\n`);
  });
}

async function probeUrl(server) {
  try {
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
    const r = await fetch(server.url, { method: 'POST', headers, body: JSON.stringify(init) });
    const text = await r.text();
    const session = r.headers.get('mcp-session-id');
    const ok = r.ok && text.includes('"serverInfo"');
    let tools = [];
    if (ok) {
      const h = { ...headers, ...(session ? { 'mcp-session-id': session } : {}) };
      await fetch(server.url, { method: 'POST', headers: h, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
      const t = await (await fetch(server.url, { method: 'POST', headers: h, body: JSON.stringify(list) })).text();
      tools = [...t.matchAll(/"name":"([^"]+)"/g)].map((m) => m[1]);
    }
    return { ok, status: r.status, tools };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

const results = {};
for (const [name, server] of Object.entries(config)) {
  results[name] = server.disabled ? { ok: false, error: 'disabled in config' } : server.url ? await probeUrl(server) : await probeStdio(server);
  console.log(`${results[name].ok ? 'PASS' : 'FAIL'}  ${name}  ${results[name].ok ? `tools: ${results[name].tools.join(', ')}` : results[name].error}`);
}
mkdirSync(path.join(root, 'logs'), { recursive: true });
writeFileSync(path.join(root, 'logs', 'mcp-probe.json'), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
process.exit(Object.values(results).every((r) => r.ok) ? 0 : 1);
