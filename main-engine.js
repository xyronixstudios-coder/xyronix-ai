// Xyronix AI: motor yöneticisi (boş port, otomatik yeniden başlatma, yedek bayraklar) + görsel üretim/düzenleme + indirme iptali
const { app, ipcMain, dialog } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), { pathToFileURL } = require('url');
const X = require('./main-extra.js');
const HOME = path.join(os.homedir(), '.xyronix'), MODELS = path.join(HOME, 'models'), RES = process.resourcesPath || '', IMGS = path.join(HOME, 'images'), PIDF = path.join(HOME, 'engine.pid');
fs.mkdirSync(IMGS, { recursive: true });
const log = X.log, sleep = ms => new Promise(r => setTimeout(r, ms));
const send = (c, d) => { const w = global.XYWIN; if (w && !w.isDestroyed()) w.webContents.send(c, d); };
const modelPath = f => [MODELS, path.join(RES, 'models-bundled'), path.join(__dirname, 'models-bundled')].map(d => path.join(d, f)).find(fs.existsSync) || null;
function findServer() {
  const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
  for (const d of [path.join(RES, 'bin'), path.join(__dirname, 'bin'), path.join(HOME, 'bin')]) { const p = path.join(d, exe); if (fs.existsSync(p)) { try { fs.chmodSync(p, 0o755); } catch {} return p; } }
  return exe;
}
const freePort = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const thr = () => { const n = os.cpus().length; return n >= 4 ? Math.ceil(n / 2) : n; };
function killStale() {
  try { const pid = +fs.readFileSync(PIDF, 'utf8'); if (pid && process.platform === 'linux') { let ok = false; try { ok = /llama/.test(fs.readFileSync('/proc/' + pid + '/comm', 'utf8')); } catch {} if (ok) { process.kill(pid); log('eski motor süreci kapatıldı: ' + pid); } } } catch {}
  try { fs.unlinkSync(PIDF); } catch {}
}
/* ---------- motor ---------- */
const E = { proc: null, port: 0, params: null, want: false, starting: null, tail: '', crashes: [] };
function argsFor(p, port, full) {
  const a = ['-m', p.file, '--host', '127.0.0.1', '--port', String(port), '-c', String(p.ctx || 4096), '-t', String(thr()), '-np', '1'];
  if (full) a.push('-b', '256', '-ub', '128', '--no-webui', '--context-shift', '--jinja');
  if (p.mm) a.push('--mmproj', p.mm);
  return a;
}
async function launch(p, full) {
  const port = await freePort(); let exited = null; E.tail = '';
  const proc = spawn(findServer(), argsFor(p, port, full), { stdio: ['ignore', 'ignore', 'pipe'] });
  proc.stderr.on('data', d => { E.tail = (E.tail + d).slice(-1500); log('llama: ' + d); });
  proc.on('error', e => { exited = 'spawn: ' + e.message; E.tail += e.message; });
  proc.on('exit', c => { exited = exited || ('exit ' + c); });
  for (let i = 0; i < 300; i++) {
    if (exited) return { ok: false, code: exited };
    try { const r = await fetch(`http://127.0.0.1:${port}/health`); if (r.ok) return { ok: true, proc, port }; } catch {}
    await sleep(1000);
  }
  try { proc.kill(); } catch {} return { ok: false, code: 'timeout' };
}
async function templateOk(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/apply-template`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'system', content: 'SYSMARK' }, { role: 'user', content: 'USERMARK' }] }) });
    if (!r.ok) return true; const p = String((await r.json()).prompt || ''); return p.includes('USERMARK') && p.includes('SYSMARK');
  } catch { return true; }
}
function friendly(tail, code) {
  const t = tail + ' ' + code;
  if (/spawn.*ENOENT|ENOENT/.test(t)) return 'llama-server bulunamadı (Tanılama sayfasına bak)';
  if (/unknown model architecture|unsupported architecture/i.test(t)) return 'Bu model için motor (llama.cpp) çok eski; uygulamayı güncelle.';
  if (/out of memory|failed to allocate|bad_alloc|cannot allocate|std::bad_alloc/i.test(t)) return 'Bellek yetersiz: daha küçük model veya daha küçük bağlam seç.';
  if (/failed to open GGUF|invalid magic|not a valid|failed to load model|corrupt/i.test(t)) return 'Model dosyası bozuk ya da eksik inmiş; silip tekrar indir.';
  if (code === 'timeout') return 'Model 5 dakikada hazır olmadı.';
  return (tail.trim().split('\n').slice(-2).join(' ') || code).slice(0, 300);
}
async function engKill() {
  E.want = false; const p = E.proc; E.proc = null; E.port = 0;
  if (p) { const done = new Promise(r => p.once('exit', r)); try { p.kill(); } catch {} await Promise.race([done, sleep(3000)]); try { p.kill('SIGKILL'); } catch {} }
  try { fs.unlinkSync(PIDF); } catch {}
}
function engStart(p) {
  if (E.starting) return E.starting;
  E.starting = (async () => {
    await engKill();
    let r = await launch(p, true);
    if (!r.ok && r.code !== 'timeout' && !/bellek|memory/i.test(E.tail)) { log('isteğe bağlı bayraklar olmadan yeniden deneniyor (' + r.code + ')'); r = await launch(p, false); }
    if (!r.ok) return { ok: false, error: friendly(E.tail, r.code) };
    if (!(await templateOk(r.port))) {
      log('sohbet şablonu bozuk görünüyor, ek bayraklar olmadan yeniden başlatılıyor'); try { r.proc.kill(); } catch {} await sleep(500);
      r = await launch(p, false); if (!r.ok) return { ok: false, error: friendly(E.tail, r.code) };
      if (!(await templateOk(r.port))) log('uyarı: sohbet şablonu doğrulanamadı');
    }
    E.proc = r.proc; E.port = r.port; E.params = p; E.want = true; try { fs.writeFileSync(PIDF, String(r.proc.pid)); } catch {}
    r.proc.on('exit', c => onExit(r.proc, c));
    log('motor hazır: port ' + r.port); return { ok: true, port: r.port };
  })().finally(() => { E.starting = null; });
  return E.starting;
}
async function onExit(proc, code) {
  if (E.proc !== proc) return; E.proc = null; E.port = 0; if (!E.want) return;
  const now = Date.now(); E.crashes = E.crashes.filter(t => now - t < 120000); E.crashes.push(now);
  log('motor çöktü (kod ' + code + ')');
  if (E.crashes.length > 3) { E.want = false; send('engine', { error: 'Motor tekrar tekrar çöktü: ' + friendly(E.tail, 'exit ' + code) }); return; }
  send('eng:restarting', {}); const r = await engStart(E.params);
  if (r.ok) send('eng:restarted', { port: r.port }); else send('engine', { error: r.error });
}
ipcMain.handle('eng:start', (_, file, ctx, mm, tpl) => {
  const fp = modelPath(file); if (!fp) return { ok: false, error: 'Model dosyası bulunamadı: ' + file };
  return engStart({ file: fp, ctx, mm: mm ? modelPath(mm) || '' : '', tpl: tpl || '' });
});
ipcMain.handle('eng:ensure', async () => { if (E.proc && E.port) return { ok: true, port: E.port }; if (E.starting) return E.starting; if (E.params) return engStart(E.params); return { ok: false, error: 'Model yüklü değil' }; });
ipcMain.handle('eng:stop', async () => { await engKill(); E.params = null; return true; });
app.on('will-quit', () => { E.want = false; try { E.proc && E.proc.kill(); } catch {} });
killStale();

/* ---------- indirme iptali (yalnızca .part silinir) ---------- */
ipcMain.handle('dl:remove', async (_, id, files) => {
  const d = X.dls[id]; if (d) { d.cancel = true; d.ac.abort(); for (let i = 0; i < 30 && X.dls[id]; i++) await sleep(100); }
  for (const f of files || []) { try { fs.unlinkSync(path.join(MODELS, path.basename(f) + '.part')); } catch {} }
  send('dl:p', { id, removed: true }); return true;
});

/* ---------- görsel üretim / düzenleme ---------- */
const dp = u => { const [a, b] = u.split(','); return { mime: a.slice(5, a.indexOf(';')), b64: b }; };
async function genImages(r) {
  const [t, defBase] = X.PROV[r.provider] || X.PROV.custom, key = X.getKey(r.provider), base = (r.base || defBase).replace(/\/$/, '');
  if (!base) throw new Error('Adres (Base URL) boş'); const out = [], n = Math.max(1, Math.min(4, r.n || 1));
  if (t === 'gm') {
    for (let i = 0; i < n; i++) {
      const parts = []; if (r.image) { const p = dp(r.image); parts.push({ inlineData: { mimeType: p.mime, data: p.b64 } }); } parts.push({ text: r.prompt });
      const res = await fetch(`${base}/models/${r.model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }) });
      const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + JSON.stringify(j).slice(0, 300));
      const ps = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [], im = ps.find(p => p.inlineData || p.inline_data);
      if (!im) throw new Error('Görsel dönmedi: ' + (ps.map(p => p.text || '').join(' ').slice(0, 200) || JSON.stringify(j).slice(0, 200)));
      const d = im.inlineData || im.inline_data; out.push(`data:${d.mimeType || d.mime_type || 'image/png'};base64,${d.data}`);
    }
    return out;
  }
  const h = {}; if (key) h.Authorization = 'Bearer ' + key; const sizeOk = r.provider === 'openai' || r.provider === 'custom';
  for (let i = 0; i < n; i++) {
    let res;
    if (r.image) {
      const fd = new FormData(); fd.append('model', r.model); fd.append('prompt', r.prompt); const p = dp(r.image);
      fd.append('image', new Blob([Buffer.from(p.b64, 'base64')], { type: p.mime }), 'image.' + (p.mime.split('/')[1] || 'png'));
      if (r.mask) { const m = dp(r.mask); fd.append('mask', new Blob([Buffer.from(m.b64, 'base64')], { type: m.mime }), 'mask.png'); }
      res = await fetch(base + '/images/edits', { method: 'POST', headers: h, body: fd });
    } else {
      const body = { model: r.model, prompt: r.prompt, n: 1 }; if (r.size && sizeOk) body.size = r.size; if (!/^gpt-image/.test(r.model)) body.response_format = 'b64_json';
      res = await fetch(base + '/images/generations', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    }
    const txt = await res.text(); let j; try { j = JSON.parse(txt); } catch { throw new Error('HTTP ' + res.status + ' ' + txt.slice(0, 200)); }
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + ((j.error && (j.error.message || j.error)) || txt.slice(0, 300)));
    const d = j.data && j.data[0]; if (!d) throw new Error('Görsel dönmedi');
    if (d.b64_json) out.push('data:image/png;base64,' + d.b64_json);
    else if (d.url) { const u = await fetch(d.url), b = Buffer.from(await u.arrayBuffer()); out.push('data:' + (u.headers.get('content-type') || 'image/png') + ';base64,' + b.toString('base64')); }
    else throw new Error('Görsel dönmedi');
  }
  return out;
}
ipcMain.handle('img:gen', async (_, r) => { try { return { images: await genImages(r) }; } catch (e) { log('görsel: ' + (e.message || e)); return { error: String(e.message || e) }; } });
ipcMain.handle('img:save', (_, id, url) => { const head = url.slice(0, 30), ext = /jpeg/.test(head) ? 'jpg' : /webp/.test(head) ? 'webp' : 'png', f = path.join(IMGS, id + '.' + ext); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); return { path: f, url: pathToFileURL(f).href }; });
ipcMain.handle('img:read', (_, p) => { const b = fs.readFileSync(p), ext = path.extname(p).slice(1).replace('jpg', 'jpeg'); return 'data:image/' + ext + ';base64,' + b.toString('base64'); });
ipcMain.handle('img:del', (_, p) => { try { fs.unlinkSync(p); } catch {} return true; });
ipcMain.handle('img:export', async (_, p) => { const r = await dialog.showSaveDialog(global.XYWIN, { defaultPath: path.basename(p) }); if (r.canceled) return false; fs.copyFileSync(p, r.filePath); return true; });
module.exports = { E };
