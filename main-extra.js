// Xyronix AI: ana süreç eklentileri — indirme yöneticisi, API, tanılama, ekran yakalama, OCR, TTS, Python çekirdeği
const { app, ipcMain, BrowserWindow, desktopCapturer, screen, safeStorage } = require('electron');
const { spawn, execFile, execFileSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), net = require('net');
const HOME = path.join(os.homedir(), '.xyronix'), MODELS = path.join(HOME, 'models'), RES = process.resourcesPath || '';
fs.mkdirSync(MODELS, { recursive: true });
const LOG = [];
function log(m) { const l = new Date().toTimeString().slice(0, 8) + ' ' + String(m).trim(); LOG.push(l); if (LOG.length > 400) LOG.shift(); try { fs.appendFileSync(path.join(HOME, 'log.txt'), l + '\n'); } catch {} }
const send = (c, d) => { const w = global.XYWIN; if (w && !w.isDestroyed()) w.webContents.send(c, d); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const which = c => { try { execFileSync(process.platform === 'win32' ? 'where' : 'which', [c], { stdio: 'ignore' }); return true; } catch { return false; } };

/* ---------- indirme yöneticisi (devam ettirme, hız, kalan süre) ---------- */
const dls = {};
async function fetchTo(id, url, dest, part) {
  const d = dls[id] = { ac: new AbortController(), cancel: false };
  let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
  const headers = { 'User-Agent': 'XyronixAI/2.1' }; if (have) headers.Range = 'bytes=' + have + '-';
  const r = await fetch(url, { headers, signal: d.ac.signal, redirect: 'follow' });
  if (r.status === 416) { fs.renameSync(part, dest); delete dls[id]; return; }
  if (r.status === 401 || r.status === 403) throw new Error('HTTP ' + r.status + ' (erişim izni gerekiyor)');
  if (r.status !== 200 && r.status !== 206) throw new Error('HTTP ' + r.status + ' ' + r.statusText);
  if (r.status === 200) have = 0;
  const len = +r.headers.get('content-length') || 0, total = len ? have + len : 0;
  if (total) { try { const s = fs.statfsSync(MODELS); if (s.bavail * s.bsize < (total - have) * 1.02) throw new Error('Yetersiz disk alanı'); } catch (e) { if (/disk/.test(e.message)) throw e; } }
  const ws = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
  let got = have, last = Date.now(), lastGot = got, speed = 0;
  try {
    for await (const chunk of r.body) {
      if (!ws.write(chunk)) await new Promise(res => ws.once('drain', res));
      got += chunk.length; const now = Date.now();
      if (now - last >= 350) { const inst = (got - lastGot) / ((now - last) / 1000); speed = speed ? speed * 0.7 + inst * 0.3 : inst; send('dl:p', { id, got, total, speed, eta: total && speed ? (total - got) / speed : 0 }); last = now; lastGot = got; }
    }
  } finally { await new Promise(res => ws.end(res)); }
  if (total && got < total) throw new Error('Bağlantı kesildi (' + got + '/' + total + ')');
  fs.renameSync(part, dest); delete dls[id]; send('dl:p', { id, got, total: total || got });
}
ipcMain.handle('dl:start', async (_, id, url, file) => {
  if (dls[id]) return { error: 'zaten indiriliyor' };
  const dest = path.join(MODELS, path.basename(file)); let last = '';
  for (let a = 0; a < 4; a++) {
    try { await fetchTo(id, url, dest, dest + '.part'); log('indirildi: ' + file); return { ok: true }; }
    catch (e) {
      const d = dls[id]; if (e.name === 'AbortError' || (d && d.cancel)) { delete dls[id]; return { paused: true }; }
      last = String(e.message || e); log('indirme ' + file + ' deneme ' + (a + 1) + ': ' + last); delete dls[id];
      send('dl:p', { id, retry: a + 1, err: last }); if (/HTTP 4(?!29)/.test(last) || /disk/.test(last)) break; await sleep(1500 * (a + 1));
    }
  }
  return { error: last };
});
ipcMain.handle('dl:cancel', (_, id) => { const d = dls[id]; if (d) { d.cancel = true; d.ac.abort(); } return true; });

/* ---------- API sağlayıcıları (anahtarlar şifreli saklanır) ---------- */
const KEYF = path.join(HOME, 'keys.json');
const readKeys = () => { try { return JSON.parse(fs.readFileSync(KEYF, 'utf8')); } catch { return {}; } };
const enc = s => (safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(s).toString('base64') : 'p:' + Buffer.from(s).toString('base64'));
const dec = v => { if (!v) return ''; try { return v[0] === 'e' ? safeStorage.decryptString(Buffer.from(v.slice(2), 'base64')) : Buffer.from(v.slice(2), 'base64').toString(); } catch { return ''; } };
ipcMain.handle('key:set', (_, p, v) => { const k = readKeys(); if (v) k[p] = enc(v); else delete k[p]; fs.writeFileSync(KEYF, JSON.stringify(k), { mode: 0o600 }); return true; });
ipcMain.handle('key:has', () => Object.fromEntries(Object.keys(readKeys()).map(p => [p, true])));
const PROV = { openai: ['oa', 'https://api.openai.com/v1'], openrouter: ['oa', 'https://openrouter.ai/api/v1'], groq: ['oa', 'https://api.groq.com/openai/v1'], mistral: ['oa', 'https://api.mistral.ai/v1'], deepseek: ['oa', 'https://api.deepseek.com'], xai: ['oa', 'https://api.x.ai/v1'], together: ['oa', 'https://api.together.xyz/v1'], anthropic: ['an', 'https://api.anthropic.com/v1'], gemini: ['gm', 'https://generativelanguage.googleapis.com/v1beta'], custom: ['oa', ''] };
const aborts = {};
const dataParts = u => { const [a, b] = u.split(','); return { mime: a.slice(5, a.indexOf(';')), b64: b }; };
ipcMain.handle('api:stream', async (_, id, r) => {
  const ac = aborts[id] = new AbortController();
  try {
    const [t, defBase] = PROV[r.provider] || PROV.custom, key = dec(readKeys()[r.provider]), base = (r.base || defBase).replace(/\/$/, ''), M = r.messages;
    if (!base) throw new Error('Adres (Base URL) boş');
    let url, headers = { 'Content-Type': 'application/json' }, body;
    const sys = M.filter(m => m.role === 'system').map(m => m.content).join('\n'), rest = M.filter(m => m.role !== 'system');
    if (t === 'oa') {
      url = base + '/chat/completions'; if (key) headers.Authorization = 'Bearer ' + key;
      body = { model: r.model, stream: true, temperature: r.temp, max_tokens: r.max, messages: M.map(m => ({ role: m.role, content: m.images && m.images.length ? [{ type: 'text', text: m.content }, ...m.images.map(u => ({ type: 'image_url', image_url: { url: u } }))] : m.content })) };
    } else if (t === 'an') {
      url = base + '/messages'; headers['x-api-key'] = key; headers['anthropic-version'] = '2023-06-01';
      body = { model: r.model, stream: true, max_tokens: r.max || 1024, temperature: Math.min(1, r.temp), system: sys, messages: rest.map(m => ({ role: m.role, content: m.images && m.images.length ? [...m.images.map(u => { const p = dataParts(u); return { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.b64 } }; }), { type: 'text', text: m.content }] : m.content })) };
    } else {
      url = base + '/models/' + r.model + ':streamGenerateContent?alt=sse'; headers['x-goog-api-key'] = key;
      body = { systemInstruction: { parts: [{ text: sys }] }, contents: rest.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [...(m.images || []).map(u => { const p = dataParts(u); return { inlineData: { mimeType: p.mime, data: p.b64 } }; }), { text: m.content }] })), generationConfig: { temperature: r.temp, maxOutputTokens: r.max } };
    }
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: ac.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (await res.text()).slice(0, 300));
    let buf = '', fin = ''; const td = new TextDecoder();
    for await (const ch of res.body) {
      buf += td.decode(ch, { stream: true }); const ls = buf.split('\n'); buf = ls.pop();
      for (const l of ls) {
        if (!l.startsWith('data:')) continue; const dd = l.slice(5).trim(); if (dd === '[DONE]') continue;
        try {
          const j = JSON.parse(dd); let x = '';
          if (t === 'oa') { const c = j.choices && j.choices[0]; x = (c && c.delta && c.delta.content) || ''; if (c && c.finish_reason) fin = c.finish_reason; }
          else if (t === 'an') { if (j.type === 'content_block_delta' && j.delta && j.delta.text) x = j.delta.text; if (j.type === 'message_delta' && j.delta && j.delta.stop_reason) fin = j.delta.stop_reason === 'max_tokens' ? 'length' : 'stop'; }
          else { const c = j.candidates && j.candidates[0]; x = ((c && c.content && c.content.parts) || []).map(p => p.text || '').join(''); if (c && c.finishReason) fin = c.finishReason === 'MAX_TOKENS' ? 'length' : 'stop'; }
          if (x) send('api:chunk', { id, t: x });
        } catch {}
      }
    }
    send('api:done', { id, fin });
  } catch (e) { send('api:done', { id, err: e.name === 'AbortError' ? '' : String(e.message || e) }); log('api ' + r.provider + ': ' + (e.message || e)); }
  finally { delete aborts[id]; }
  return true;
});
ipcMain.handle('api:abort', (_, id) => { if (aborts[id]) aborts[id].abort(); return true; });
ipcMain.handle('api:models', async (_, p, b) => {
  try {
    const [t, defBase] = PROV[p] || PROV.custom, key = dec(readKeys()[p]), base = (b || defBase).replace(/\/$/, ''); if (!base) throw new Error('Adres (Base URL) boş');
    let url = base + '/models', h = {};
    if (t === 'oa') { if (key) h.Authorization = 'Bearer ' + key; } else if (t === 'an') { h['x-api-key'] = key; h['anthropic-version'] = '2023-06-01'; url += '?limit=100'; } else h['x-goog-api-key'] = key;
    const r = await fetch(url, { headers: h }); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
    const j = await r.json(); return { models: (j.data || j.models || []).map(m => (m.id || m.name || '').replace(/^models\//, '')).filter(Boolean).sort() };
  } catch (e) { return { error: String(e.message || e) }; }
});

/* ---------- ekran yakalama + OCR ---------- */
function cliShot() {
  const f = path.join(os.tmpdir(), 'xy-' + Date.now() + '.png');
  const tries = process.platform === 'darwin' ? [['screencapture', ['-x', f]]] : process.platform === 'win32' ? [] : [['grim', [f]], ['gnome-screenshot', ['-f', f]], ['spectacle', ['-b', '-n', '-f', '-o', f]], ['maim', [f]], ['scrot', ['-o', f]], ['import', ['-window', 'root', f]]];
  return (async () => { for (const [c, a] of tries) { const ok = await new Promise(r => execFile(c, a, { timeout: 8000 }, e => r(!e && fs.existsSync(f)))); if (ok) { const b = fs.readFileSync(f); fs.unlinkSync(f); log('ekran: ' + c); return b; } } return null; })();
}
async function grab() {
  try {
    const d = screen.getPrimaryDisplay(), src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) } });
    if (src[0] && !src[0].thumbnail.isEmpty()) return src[0].thumbnail.toDataURL(); log('desktopCapturer boş döndü (' + src.length + ')');
  } catch (e) { log('desktopCapturer: ' + e.message); }
  const b = await cliShot(); return b ? 'data:image/png;base64,' + b.toString('base64') : null;
}
function findFile(d, n) { let hit = null; (function w(p, dep) { if (dep > 3) return; for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); if (e.isDirectory()) w(q, dep + 1); else if (e.name === n && (!hit || /best_int/.test(q))) hit = q; } })(d, 0); return hit; }
let ocrW = null;
async function ocrBuf(buf) {
  const errs = [];
  try {
    if (!ocrW) {
      const { createWorker } = require('tesseract.js'), dir = path.join(HOME, 'tessdata'); fs.mkdirSync(dir, { recursive: true });
      for (const l of ['eng', 'tur']) {
        const dst = path.join(dir, l + '.traineddata');
        if (!fs.existsSync(dst)) { const f = findFile(path.dirname(require.resolve(`@tesseract.js-data/${l}/package.json`)), l + '.traineddata.gz'); if (!f) throw new Error('dil verisi yok: ' + l); fs.writeFileSync(dst, zlib.gunzipSync(fs.readFileSync(f))); }
      }
      const wp = path.join(path.dirname(require.resolve('tesseract.js/package.json')), 'src', 'worker-script', 'node', 'index.js').replace('app.asar', 'app.asar.unpacked');
      ocrW = await createWorker('tur+eng', 1, { langPath: dir, cachePath: dir, workerPath: wp, gzip: false });
    }
    return (await ocrW.recognize(buf)).data.text.trim();
  } catch (e) { errs.push('tesseract.js: ' + e.message); ocrW = null; log('ocr: ' + e.message); }
  const t = await new Promise(res => { try { const p = execFile('tesseract', ['stdin', 'stdout', '-l', 'tur+eng'], { timeout: 30000, maxBuffer: 1 << 24 }, (e, o) => res(e ? null : o)); p.stdin.on('error', () => {}); p.stdin.end(buf); } catch { res(null); } });
  if (t != null) return t.trim();
  errs.push('sistemde tesseract yok'); throw new Error(errs.join(' | '));
}
ipcMain.handle('ocr', async (_, b64) => { try { return { text: await ocrBuf(Buffer.from(b64, 'base64')) }; } catch (e) { return { error: e.message }; } });
ipcMain.handle('snap2', async (_, hint, doOcr) => {
  const w = global.XYWIN; w.hide(); await sleep(400);
  const shot = await grab();
  if (!shot) { w.show(); return { error: 'Ekran yakalanamadı. Wayland ise X11 oturumu aç veya grim / gnome-screenshot / spectacle / scrot kur. Ayrıntı: Tanılama sayfası.' }; }
  const ov = new BrowserWindow({ fullscreen: true, frame: false, alwaysOnTop: true, skipTaskbar: true, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  ov.loadFile(path.join(__dirname, 'overlay.html')); ov.webContents.once('did-finish-load', () => ov.webContents.send('shot', { u: shot, hint }));
  const img = await new Promise(res => { ipcMain.once('snap:done', (_, d) => res(d)); ov.on('closed', () => res(null)); });
  ipcMain.removeAllListeners('snap:done'); if (!ov.isDestroyed()) ov.close(); w.show(); w.focus();
  if (!img) return { cancel: true };
  if (!doOcr) return { img, text: '' };
  try { return { img, text: await ocrBuf(Buffer.from(img.split(',')[1], 'base64')) }; } catch (e) { return { img, text: '', error: 'OCR: ' + e.message }; }
});

/* ---------- sesli okuma (sistem TTS) ---------- */
let ttsP = null;
ipcMain.handle('tts:say', (_, text, lang) => new Promise(res => {
  if (ttsP) { try { ttsP.kill(); } catch {} }
  let cmd, args; const env = { ...process.env, XYT: text }; lang = lang || 'en';
  if (process.platform === 'win32') { cmd = 'powershell.exe'; args = ['-NoProfile', '-Command', 'Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Speak($env:XYT)']; }
  else if (process.platform === 'darwin') { cmd = 'say'; args = [text]; }
  else if (which('spd-say')) { cmd = 'spd-say'; args = ['-w', '-l', lang, text]; }
  else if (which('espeak-ng')) { cmd = 'espeak-ng'; args = ['-v', lang, text]; }
  else if (which('espeak')) { cmd = 'espeak'; args = ['-v', lang, text]; }
  else return res({ error: 'TTS yok' });
  ttsP = spawn(cmd, args, { env, stdio: 'ignore' }); ttsP.on('error', e => res({ error: e.message })); ttsP.on('close', () => res({ ok: true }));
}));
ipcMain.handle('tts:stop', () => { if (ttsP) { try { ttsP.kill(); } catch {} } return true; });

/* ---------- Python çekirdeği ---------- */
const CORE = { port: 0, token: crypto.randomBytes(8).toString('hex'), proc: null, err: '' };
function startCore() {
  const exe = process.platform === 'win32' ? 'xyronix-core.exe' : 'xyronix-core', bin = path.join(RES, 'core', exe), py = path.join(__dirname, 'core', 'xyronix_core.py');
  let cmd, pre = [];
  if (fs.existsSync(bin)) { cmd = bin; try { fs.chmodSync(bin, 0o755); } catch {} } else if (fs.existsSync(py)) { cmd = process.platform === 'win32' ? 'python' : 'python3'; pre = [py]; } else { CORE.err = 'çekirdek dosyası bulunamadı'; log('core: ' + CORE.err); return; }
  const s = net.createServer(); s.listen(0, '127.0.0.1', () => {
    CORE.port = s.address().port; s.close(() => {
      CORE.proc = spawn(cmd, [...pre, '--port', String(CORE.port), '--home', HOME, '--token', CORE.token], { stdio: ['ignore', 'pipe', 'pipe'] });
      CORE.proc.stdout.on('data', d => log('core: ' + d)); CORE.proc.stderr.on('data', d => log('core!: ' + d));
      CORE.proc.on('error', e => { CORE.err = e.message; CORE.proc = null; log('core başlatılamadı: ' + e.message); });
      CORE.proc.on('exit', c => { log('core çıktı: ' + c); CORE.proc = null; });
    });
  });
}
app.whenReady().then(startCore);
app.on('will-quit', () => { if (CORE.proc) CORE.proc.kill(); if (ttsP) try { ttsP.kill(); } catch {} });
ipcMain.handle('core:info', () => ({ port: CORE.port, token: CORE.token, running: !!CORE.proc && CORE.port > 0, err: CORE.err }));

/* ---------- tanılama ---------- */
ipcMain.handle('diag', async () => {
  const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
  const ep = [path.join(RES, 'bin'), path.join(__dirname, 'bin'), path.join(HOME, 'bin')].map(d => path.join(d, exe)).find(fs.existsSync);
  const models = []; for (const d of [MODELS, path.join(RES, 'models-bundled')]) { try { for (const f of fs.readdirSync(d)) if (/\.(gguf|part)$/.test(f)) models.push({ name: f, size: fs.statSync(path.join(d, f)).size }); } catch {} }
  let core = { ok: false, info: CORE.err || 'çalışmıyor' };
  if (CORE.proc && CORE.port) { try { const r = await fetch(`http://127.0.0.1:${CORE.port}/health`, { headers: { 'X-Token': CORE.token } }); const j = await r.json(); core = { ok: true, info: 'v' + j.version + ' · ' + Object.entries(j.features).map(([k, v]) => k + (v ? ' ✓' : ' ✗')).join(' ') }; } catch (e) { core.info = e.message; } }
  let cap = { ok: false, info: '' };
  try { const s = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 8, height: 8 } }); cap = { ok: s.length > 0, info: s.length + ' ekran · ' + (process.env.XDG_SESSION_TYPE || process.platform) }; } catch (e) { cap.info = e.message; }
  if (!cap.ok) { const t = ['grim', 'gnome-screenshot', 'spectacle', 'maim', 'scrot', 'import'].filter(which); if (t.length) cap = { ok: true, info: 'yedek araçlar: ' + t.join(', ') }; }
  let ocr = { ok: false, info: '' };
  try { require.resolve('tesseract.js/package.json'); require.resolve('@tesseract.js-data/tur/package.json'); ocr = { ok: true, info: 'tesseract.js + tur/eng' + (ocrW ? ' (hazır)' : '') }; } catch (e) { ocr.info = 'tesseract.js yok'; }
  if (!ocr.ok && which('tesseract')) ocr = { ok: true, info: 'sistem tesseract' };
  const tts = ['spd-say', 'espeak-ng', 'espeak'].filter(which), ttsOk = process.platform === 'win32' || process.platform === 'darwin' || tts.length > 0;
  return { platform: process.platform + ' ' + process.arch + ' · electron ' + process.versions.electron, session: process.env.XDG_SESSION_TYPE || '-', engine: { ok: !!ep, path: ep || '' }, models, core, capture: cap, ocr, tts: { ok: ttsOk, info: ttsOk ? (tts.join(', ') || 'sistem sesi') : 'spd-say / espeak-ng kur' }, log: LOG.slice(-80) };
});
module.exports = { log, dls, MODELS, PROV, getKey: p => dec(readKeys()[p]) };
