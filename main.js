const { app, BrowserWindow, ipcMain, dialog, desktopCapturer, screen, globalShortcut } = require('electron');
const X = require('./main-extra.js');
require('./main-engine.js');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), https = require('https');
const HOME = path.join(os.homedir(), '.xyronix'), MODELS = path.join(HOME, 'models'), PORT = 8765, RES = process.resourcesPath || '';
fs.mkdirSync(MODELS, { recursive: true });
const risk = require('./ui/risk.js');
let CFG = {}; try { CFG = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'))); } catch {}
let srv = null, win, procs = {}, EXTRA_MM = null;
const send = (c, d) => win && !win.isDestroyed() && win.webContents.send(c, d);
const catalog = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'models.json')));
function modelPath(file) {
  for (const d of [MODELS, path.join(RES, 'models-bundled'), path.join(__dirname, 'models-bundled')]) { const p = path.join(d, file); if (fs.existsSync(p)) return p; }
  return null;
}
function findServer() {
  const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
  for (const d of [path.join(RES, 'bin'), path.join(__dirname, 'bin'), path.join(HOME, 'bin')]) {
    const p = path.join(d, exe);
    if (fs.existsSync(p)) { try { fs.chmodSync(p, 0o755); } catch {} return p; }
  }
  return exe;
}
function download(url, dest, onP, n = 0) {
  return new Promise((res, rej) => {
    https.get(url, { headers: { 'User-Agent': 'xyronix' } }, r => {
      if ([301, 302, 307, 308].includes(r.statusCode) && n < 8) return res(download(new URL(r.headers.location, url).href, dest, onP, n + 1));
      if (r.statusCode !== 200) return rej(new Error('HTTP ' + r.statusCode));
      const tot = +r.headers['content-length'] || 0; let got = 0; const tmp = dest + '.part', f = fs.createWriteStream(tmp);
      r.on('data', c => { got += c.length; onP(tot ? got / tot : 0); }); r.pipe(f);
      f.on('finish', () => { fs.renameSync(tmp, dest); res(); }); f.on('error', rej);
    }).on('error', rej);
  });
}
function stop() { if (srv) { const s = srv; srv = null; s.kill(); } }
function start(file, ctx) {
  stop();
  const args = ['-m', file, '--host', '127.0.0.1', '--port', String(PORT), '-c', String(ctx || 4096), '-t', String(os.cpus().length >= 4 ? Math.ceil(os.cpus().length / 2) : os.cpus().length), '-np', '1', '-b', '256', '-ub', '128', '--no-webui', ...(EXTRA_MM ? ['--mmproj', EXTRA_MM] : [])];
  const s = spawn(findServer(), args, { stdio: ['ignore', 'ignore', 'pipe'] }); srv = s; let tail = '';
  s.stderr.on('data', d => { tail = (tail + d).slice(-600); X.log('llama: ' + d); });
  s.on('error', e => { tail = e.message; });
  s.on('exit', c => { if (srv === s) { srv = null; send('engine', { error: 'Motor kapandı: ' + (tail.trim().split('\n').pop() || c) }); } });
  return s;
}
async function ready(s) {
  for (let i = 0; i < 240; i++) {
    if (srv !== s) return false;
    try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) return true; } catch {}
    await new Promise(r => setTimeout(r, 1000));
  }
  return false;
}
app.setName('Xyronix AI');
app.commandLine.appendSwitch('enable-features', 'WebRTCPipeWireCapturer');
app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
function findFile(d, n) {
  let hit = null;
  (function w(p, dep) { if (dep > 3) return; for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); if (e.isDirectory()) w(q, dep + 1); else if (e.name === n && (!hit || /best_int/.test(q))) hit = q; } })(d, 0);
  return hit;
}
let ocrW = null;
async function ocr(buf) {
  if (!ocrW) {
    const { createWorker } = require('tesseract.js'), dir = path.join(HOME, 'tessdata'); fs.mkdirSync(dir, { recursive: true });
    for (const l of ['eng', 'tur']) {
      const dst = path.join(dir, l + '.traineddata.gz');
      if (!fs.existsSync(dst)) { const f = findFile(path.dirname(require.resolve(`@tesseract.js-data/${l}/package.json`)), l + '.traineddata.gz'); if (f) fs.copyFileSync(f, dst); }
    }
    const wp = path.join(path.dirname(require.resolve('tesseract.js/package.json')), 'src', 'worker-script', 'node', 'index.js').replace('app.asar', 'app.asar.unpacked');
    ocrW = await createWorker('tur+eng', 1, { langPath: dir, cachePath: dir, workerPath: wp, gzip: true });
  }
  return (await ocrW.recognize(buf)).data.text.trim();
}
app.whenReady().then(() => {
  win = new BrowserWindow({ width: 1240, height: 800, minWidth: 820, minHeight: 560, title: 'Xyronix AI', icon: path.join(__dirname, 'build', 'icon.png'), transparent: !!CFG.transparent, backgroundColor: CFG.transparent ? '#00000000' : '#07080f', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), webSecurity: false } });
  win.setMenuBarVisibility(false);
  global.XYWIN = win;
  win.loadFile('index.html');
  globalShortcut.register('CommandOrControl+Shift+X', () => send('snap:hotkey', 1));
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { stop(); Object.values(procs).forEach(p => p.kill()); app.quit(); });
ipcMain.handle('hw', () => ({ ram: +(os.totalmem() / 2 ** 30).toFixed(1), cores: os.cpus().length, user: os.userInfo().username, home: os.homedir(), platform: process.platform }));
ipcMain.handle('catalog', () => {
  const c = catalog().map(m => ({ ...m, local: !!modelPath(m.file), mmLocal: m.mmproj ? !!modelPath(m.mmproj.file) : true })), known = new Set(c.map(m => m.file));
  for (const f of fs.readdirSync(MODELS)) if (f.endsWith('.gguf') && !known.has(f)) c.push({ id: f, name: f.replace('.gguf', ''), file: f, local: true, custom: true });
  return c;
});
ipcMain.handle('pull', async (_, m) => { await download(m.url, path.join(MODELS, m.file), p => send('progress', { id: m.id, p })); return true; });
ipcMain.handle('import', async () => {
  const r = await dialog.showOpenDialog(win, { filters: [{ name: 'GGUF', extensions: ['gguf'] }] });
  if (r.canceled) return null; const d = path.join(MODELS, path.basename(r.filePaths[0])); fs.copyFileSync(r.filePaths[0], d); return path.basename(d);
});
ipcMain.handle('load', async (_, file, ctx, mm) => {
  EXTRA_MM = mm ? modelPath(mm) : null;
  const p = modelPath(file); if (!p) return { ok: false, error: 'Model dosyası bulunamadı' };
  const s = start(p, ctx); const ok = await ready(s); return { ok, error: ok ? '' : 'Model başlatılamadı (bin/ içinde llama-server var mı?)' };
});
ipcMain.handle('term:run', (_, id, cmd, cwd, ai) => {
  if (ai && risk(cmd) === 'block') return { blocked: true };
  cwd = cwd || os.homedir();
  const m = cmd.match(/^\s*cd(?:\s+(.*))?$/);
  if (m) {
    let t = (m[1] || '~').trim().replace(/^["']|["']$/g, ''); if (t === '~' || t.startsWith('~/')) t = path.join(os.homedir(), t.slice(1));
    t = path.resolve(cwd, t);
    if (fs.existsSync(t) && fs.statSync(t).isDirectory()) return { cwd: t, instant: true };
    send('term:data', { id, s: 'cd: klasör bulunamadı: ' + t + '\n' }); return { cwd, instant: true };
  }
  const p = process.platform === 'win32' ? spawn('powershell.exe', ['-NoProfile', '-Command', cmd], { cwd }) : spawn(process.env.SHELL || '/bin/bash', ['-c', cmd], { cwd, env: { ...process.env, TERM: 'xterm-256color', CLICOLOR_FORCE: '1' } });
  procs[id] = p;
  p.stdout.on('data', d => send('term:data', { id, s: d.toString() })); p.stderr.on('data', d => send('term:data', { id, s: d.toString() }));
  p.on('error', e => send('term:data', { id, s: e.message + '\n' }));
  p.on('close', c => { delete procs[id]; send('term:done', { id, code: c }); });
  return { cwd };
});
ipcMain.handle('term:kill', (_, id) => { if (procs[id]) procs[id].kill(); return true; });
ipcMain.handle('kb', () => JSON.parse(fs.readFileSync(path.join(__dirname, 'kb.json'))));
ipcMain.handle('snap', async (_, hint) => {
  win.hide(); await new Promise(r => setTimeout(r, 350));
  let shot;
  try {
    const d = screen.getPrimaryDisplay(), src = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: d.size.width * d.scaleFactor, height: d.size.height * d.scaleFactor } });
    shot = src[0].thumbnail.toDataURL();
  } catch (e) { win.show(); return { error: 'Ekran yakalanamadı (Wayland ise X11 oturumu dene): ' + e.message }; }
  const ov = new BrowserWindow({ fullscreen: true, frame: false, alwaysOnTop: true, skipTaskbar: true, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  ov.loadFile('overlay.html'); ov.webContents.once('did-finish-load', () => ov.webContents.send('shot', { u: shot, hint }));
  const img = await new Promise(res => { ipcMain.once('snap:done', (_, d) => res(d)); ov.on('closed', () => res(null)); });
  ipcMain.removeAllListeners('snap:done'); if (!ov.isDestroyed()) ov.close(); win.show(); win.focus();
  if (!img) return { cancel: true };
  try { return { img, text: await ocr(Buffer.from(img.split(',')[1], 'base64')) }; }
  catch (e) { return { img, text: '', error: 'Metin okuma (OCR) başlatılamadı: ' + e.message }; }
});
ipcMain.handle('cfg', (_, patch) => { if (patch) { Object.assign(CFG, patch); fs.writeFileSync(path.join(HOME, 'config.json'), JSON.stringify(CFG)); } return CFG; });
ipcMain.handle('relaunch', () => { app.relaunch(); app.exit(0); });
ipcMain.handle('unload', () => { stop(); return true; });
