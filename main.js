const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { spawn, exec } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), https = require('https');
const HOME = path.join(os.homedir(), '.xyronix'), MODELS = path.join(HOME, 'models');
const PORT = 8765; let srv = null, win;
fs.mkdirSync(MODELS, { recursive: true });
const catalog = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'models.json')));
function findServer() {
  const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
  for (const d of [path.join(process.resourcesPath || '', 'bin'), path.join(__dirname, 'bin'), path.join(HOME, 'bin')])
    if (fs.existsSync(path.join(d, exe))) return path.join(d, exe);
  return exe; // PATH
}
function download(url, dest, onP, redirects = 0) {
  return new Promise((res, rej) => {
    https.get(url, { headers: { 'User-Agent': 'xyronix' } }, r => {
      if ([301, 302, 307, 308].includes(r.statusCode) && redirects < 8) return res(download(new URL(r.headers.location, url).href, dest, onP, redirects + 1));
      if (r.statusCode !== 200) return rej(new Error('HTTP ' + r.statusCode));
      const tot = +r.headers['content-length'] || 0; let got = 0; const tmp = dest + '.part'; const f = fs.createWriteStream(tmp);
      r.on('data', c => { got += c.length; onP(tot ? got / tot : 0); }); r.pipe(f);
      f.on('finish', () => { fs.renameSync(tmp, dest); res(); }); f.on('error', rej);
    }).on('error', rej);
  });
}
function stop() { if (srv) { srv.kill(); srv = null; } }
function start(file, ctx) {
  stop();
  const cores = Math.max(1, os.cpus().length - 1);
  // Düşük RAM ayarları: mmap (varsayılan), küçük bağlam, küçük batch, q8 KV cache
  const args = ['-m', file, '--port', String(PORT), '-c', String(ctx || 2048), '-t', String(cores), '-b', '256', '-ub', '128', '-ctk', 'q8_0', '--no-webui'];
  srv = spawn(findServer(), args, { stdio: 'ignore' });
  srv.on('error', e => win && win.webContents.send('engine', { error: e.message }));
  srv.on('exit', () => { srv = null; });
}
async function ready() { for (let i = 0; i < 120; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/health`); if (r.ok) return true; } catch {} await new Promise(r => setTimeout(r, 1000)); } return false; }
app.whenReady().then(() => {
  win = new BrowserWindow({ width: 1180, height: 780, backgroundColor: '#0e0f13', autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), webSecurity: false } });
  win.loadFile('index.html');
});
app.on('window-all-closed', () => { stop(); app.quit(); });
ipcMain.handle('hw', () => ({ ram: +(os.totalmem() / 2 ** 30).toFixed(1), cores: os.cpus().length, port: PORT }));
ipcMain.handle('catalog', () => catalog().map(m => ({ ...m, local: fs.existsSync(path.join(MODELS, m.file)) })));
ipcMain.handle('local', () => fs.readdirSync(MODELS).filter(f => f.endsWith('.gguf')));
ipcMain.handle('pull', async (_, m) => { await download(m.url, path.join(MODELS, m.file), p => win.webContents.send('progress', { id: m.id, p })); return true; });
ipcMain.handle('import', async () => { const r = await dialog.showOpenDialog(win, { filters: [{ name: 'GGUF', extensions: ['gguf'] }] }); if (r.canceled) return null; const d = path.join(MODELS, path.basename(r.filePaths[0])); fs.copyFileSync(r.filePaths[0], d); return path.basename(d); });
ipcMain.handle('load', async (_, file, ctx) => { start(path.join(MODELS, file), ctx); return ready(); });
ipcMain.handle('unload', () => { stop(); return true; });
ipcMain.handle('sh', (_, cmd, cwd) => new Promise(r => exec(cmd, { cwd: cwd || os.homedir(), timeout: 60000, maxBuffer: 2 ** 22 }, (e, o, er) => r((o || '') + (er || '') + (e && !o && !er ? e.message : '')))));
