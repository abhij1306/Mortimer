// Uses the owner's own Claude Code sign-in as the agents' mind. No key is read here. For running the desk on your own computer.
import { spawn } from 'node:child_process';
const run = (args, input) => new Promise((ok, no) => { const p = spawn('claude', args, { cwd: process.env.TMPDIR || '/tmp' }); let out = '', err = ''; const t = setTimeout(() => p.kill(), 240_000); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; }); p.on('error', no); p.on('close', (c) => { clearTimeout(t); c === 0 ? ok(out) : no(new Error(`Claude Code stopped: ${(err || out).slice(-300)}`)); }); p.stdin.end(input); });
const flat = (m) => (m.length === 1 ? m[0].content : m.map((x) => `${x.role === 'assistant' ? 'YOU REPLIED' : 'MESSAGE'}:\n${x.content}`).join('\n\n') + '\n\nReply to the last message.');
export function claudeCli(model = 'sonnet') {
  const base = ['-p', '--model', model, '--no-session-persistence', '--strict-mcp-config', '--setting-sources', '', '--system-prompt', 'Follow the instructions in the message exactly.'];
  const tokens = []; // what each call used, so a meeting's size can be reported
  return {
    tokens,
    ask: async (messages) => { const r = JSON.parse(await run([...base, '--tools', '', '--output-format', 'json'], flat(messages))); if (r.is_error) throw new Error(r.result); tokens.push(r.usage); return r.result; },
    search: async (prompt) => {
      const lines = (await run([...base, '--tools', 'WebSearch', '--allowedTools', 'WebSearch', '--output-format', 'stream-json', '--verbose'], prompt)).split('\n').filter(Boolean).map((l) => JSON.parse(l)), end = lines.find((l) => l.type === 'result'); if (!end || end.is_error) throw new Error(end?.result ?? 'no answer'); tokens.push({ ...end.usage, search: true });
      const found = lines.filter((l) => l.type === 'user').flatMap((l) => [].concat(l.message.content)).filter((c) => c.type === 'tool_result').map((c) => JSON.stringify(c.content)).join('\n'), urls = [...new Set(found.match(/https?:\/\/[^\s"\\)<>\]]+/g) ?? [])];
      return { text: end.result, sources: urls.map((url) => ({ url })) };
    },
  };
}
