#!/usr/bin/env node
// Terminal kullanımı: xyronix pull|list|serve|chat
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), rl = require('readline');
const H = path.join(os.homedir(), '.xyronix'), M = path.join(H, 'models'); fs.mkdirSync(M, { recursive: true });
const cat = require('./models.json'), [cmd, arg] = process.argv.slice(2), P = 8765;
const bin = [path.join(H, 'bin'), path.join(__dirname, 'bin')].map(d => path.join(d, 'llama-server' + (process.platform === 'win32' ? '.exe' : ''))).find(fs.existsSync) || 'llama-server';
(async () => {
  if (cmd === 'list') return cat.forEach(m => console.log(m.id.padEnd(12), m.size.padEnd(9), fs.existsSync(path.join(M, m.file)) ? '[indirildi]' : '', m.name));
  if (cmd === 'pull') { const m = cat.find(x => x.id === arg); if (!m) return console.log('bilinmeyen model'); const r = await fetch(m.url); const t = +r.headers.get('content-length'); let g = 0; const f = fs.createWriteStream(path.join(M, m.file)); for await (const c of r.body) { g += c.length; f.write(c); process.stdout.write(`\r%${(g / t * 100).toFixed(1)}`); } return console.log('\ntamam'); }
  if (cmd === 'chat') {
    const m = cat.find(x => x.id === (arg || 'xyronix-1a')); const s = spawn(bin, ['-m', path.join(M, m.file), '--port', P, '-c', '2048', '-t', Math.max(1, os.cpus().length - 1), '-ctk', 'q8_0', '--no-webui'], { stdio: 'ignore' });
    for (let i = 0; i < 120; i++) { try { if ((await fetch(`http://127.0.0.1:${P}/health`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 1000)); }
    const hist = m.system ? [{ role: 'system', content: m.system }] : [], i = rl.createInterface({ input: process.stdin, output: process.stdout, prompt: 'sen> ' }); i.prompt();
    i.on('line', async l => { hist.push({ role: 'user', content: l }); const r = await fetch(`http://127.0.0.1:${P}/v1/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: hist, stream: true }) }); let out = ''; for await (const c of r.body) for (const ln of Buffer.from(c).toString().split('\n')) if (ln.startsWith('data: {')) { const t = JSON.parse(ln.slice(6)).choices[0].delta.content || ''; out += t; process.stdout.write(t); } hist.push({ role: 'assistant', content: out }); console.log(); i.prompt(); });
    i.on('close', () => { s.kill(); process.exit(); }); return;
  }
  console.log('kullanım: xyronix list | pull <id> | chat [id]');
})();
