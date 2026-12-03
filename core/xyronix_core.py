#!/usr/bin/env python3
"""Xyronix çekirdeği: belge çevirici, konuşma tanıma (Vosk), ses/video çözümleme. Yalnızca standart kütüphane HTTP sunucusu."""
import argparse, base64, html, io, json, os, re, tempfile, threading, time, urllib.request, zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse
from xml.etree import ElementTree as ET

VER = '1.0'
HOME = os.path.join(os.path.expanduser('~'), '.xyronix')
TOKEN = ''
try:
    from pypdf import PdfReader
except Exception:
    PdfReader = None
try:
    import vosk
    vosk.SetLogLevel(-1)
except Exception:
    vosk = None
try:
    import av
except Exception:
    av = None
try:
    import pypdfium2 as pdfium
except Exception:
    pdfium = None

MODELS = {'tr': 'vosk-model-small-tr-0.3', 'en': 'vosk-model-small-en-us-0.15', 'de': 'vosk-model-small-de-0.15', 'fr': 'vosk-model-small-fr-0.22',
          'es': 'vosk-model-small-es-0.42', 'ru': 'vosk-model-small-ru-0.22', 'it': 'vosk-model-small-it-0.22', 'pt': 'vosk-model-small-pt-0.3',
          'nl': 'vosk-model-small-nl-0.22', 'ja': 'vosk-model-small-ja-0.22', 'zh': 'vosk-model-small-cn-0.22', 'pl': 'vosk-model-small-pl-0.22'}
ST, LOADED, SESS = {}, {}, {}
CAP = 400000


def stt_dir():
    return os.path.join(HOME, 'stt')


def prepare(lang):
    lang = lang if lang in MODELS else 'en'
    s = ST.get(lang)
    if s and s['state'] in ('downloading', 'ready'):
        return s
    name = MODELS[lang]
    if os.path.isdir(os.path.join(stt_dir(), name)):
        ST[lang] = {'state': 'ready'}
        return ST[lang]
    ST[lang] = s = {'state': 'downloading', 'got': 0, 'total': 0}

    def run():
        try:
            os.makedirs(stt_dir(), exist_ok=True)
            z = os.path.join(stt_dir(), name + '.zip')
            req = urllib.request.Request('https://alphacephei.com/vosk/models/' + name + '.zip', headers={'User-Agent': 'XyronixAI'})
            with urllib.request.urlopen(req, timeout=30) as r, open(z, 'wb') as f:
                s['total'] = int(r.headers.get('Content-Length') or 0)
                while True:
                    b = r.read(1 << 16)
                    if not b:
                        break
                    f.write(b)
                    s['got'] += len(b)
            with zipfile.ZipFile(z) as zf:
                zf.extractall(stt_dir())
            os.remove(z)
            s['state'] = 'ready'
        except Exception as e:
            s['state'] = 'error'
            s['err'] = str(e)
    threading.Thread(target=run, daemon=True).start()
    return s


def model(lang):
    lang = lang if lang in MODELS else 'en'
    if lang not in LOADED:
        LOADED[lang] = vosk.Model(os.path.join(stt_dir(), MODELS[lang]))
    return LOADED[lang]


def feed(sid, lang, data):
    if not vosk:
        return {'error': 'vosk kurulu değil'}
    r = SESS.get(sid)
    if not r:
        r = SESS[sid] = vosk.KaldiRecognizer(model(lang), 16000)
    if r.AcceptWaveform(data):
        return {'text': json.loads(r.Result()).get('text', '')}
    return {'partial': json.loads(r.PartialResult()).get('partial', '')}


def end(sid):
    r = SESS.pop(sid, None)
    return {'text': json.loads(r.FinalResult()).get('text', '') if r else ''}


def transcribe_media(data, name, lang):
    if not (av and vosk):
        return None, {}, 'av veya vosk kurulu değil'
    lang = lang if lang in MODELS else 'en'
    prepare(lang)
    while ST[lang]['state'] == 'downloading':
        time.sleep(0.5)
    if ST[lang]['state'] != 'ready':
        return None, {}, 'konuşma modeli indirilemedi: ' + ST[lang].get('err', '')
    rec = vosk.KaldiRecognizer(model(lang), 16000)
    out, meta = [], {}
    with tempfile.NamedTemporaryFile(suffix=os.path.splitext(name)[1] or '.bin', delete=False) as t:
        t.write(data)
        p = t.name
    try:
        c = av.open(p)
        v = next((s for s in c.streams if s.type == 'video'), None)
        if v:
            meta.update(width=v.codec_context.width, height=v.codec_context.height)
        if c.duration:
            meta['seconds'] = round(c.duration / 1e6, 1)
        a = next((s for s in c.streams if s.type == 'audio'), None)
        if not a:
            return '', meta, 'ses kanalı yok'
        rs = av.AudioResampler(format='s16', layout='mono', rate=16000)
        n = 0
        for fr in c.decode(a):
            fs = rs.resample(fr)
            for f in (fs if isinstance(fs, list) else [fs]):
                if f is None:
                    continue
                b = f.to_ndarray().tobytes()
                n += len(b)
                if rec.AcceptWaveform(b):
                    out.append(json.loads(rec.Result()).get('text', ''))
            if n > 16000 * 2 * 900:
                break
        out.append(json.loads(rec.FinalResult()).get('text', ''))
        c.close()
    finally:
        os.unlink(p)
    return ' '.join(x for x in out if x), meta, ''


def _loc(e):
    return e.tag.rsplit('}', 1)[-1]


def _it(root, name):
    return (x for x in root.iter() if _loc(x) == name)


def docx_text(z):
    x = z.read('word/document.xml').decode('utf8', 'ignore')
    return '\n'.join(html.unescape(''.join(re.findall(r'<w:t[^>]*>(.*?)</w:t>', p, re.S))) for p in re.findall(r'<w:p[ >].*?</w:p>', x, re.S))


def pptx_text(z):
    names = sorted([n for n in z.namelist() if re.match(r'ppt/slides/slide\d+\.xml$', n)], key=lambda n: int(re.findall(r'\d+', n)[0]))
    return '\n\n'.join('--- Slide %d ---\n' % (i + 1) + '\n'.join(html.unescape(t) for t in re.findall(r'<a:t>(.*?)</a:t>', z.read(n).decode('utf8', 'ignore'), re.S)) for i, n in enumerate(names))


def xlsx_text(z):
    ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        ss = [''.join(t.text or '' for t in _it(si, 't')) for si in _it(ET.fromstring(z.read('xl/sharedStrings.xml')), 'si')]
    out = []
    for n in sorted(x for x in z.namelist() if re.match(r'xl/worksheets/sheet\d+\.xml$', x)):
        out.append('--- ' + n.split('/')[-1] + ' ---')
        for ri, row in enumerate(_it(ET.fromstring(z.read(n)), 'row')):
            if ri >= 300:
                out.append('…')
                break
            cells = []
            for c in _it(row, 'c'):
                v = next(_it(c, 'v'), None)
                if v is None:
                    cells.append(''.join(t.text or '' for t in _it(c, 't')))
                elif c.get('t') == 's' and (v.text or '').isdigit() and int(v.text) < len(ss):
                    cells.append(ss[int(v.text)])
                else:
                    cells.append(v.text or '')
            out.append('\t'.join(cells))
    return '\n'.join(out)


def strip_html(s):
    s = re.sub(r'(?is)<(script|style).*?</\1>', ' ', s)
    s = re.sub(r'(?s)<[^>]+>', ' ', s)
    return re.sub(r'[ \t]+', ' ', re.sub(r'\n\s*\n+', '\n\n', html.unescape(s))).strip()


def pdf_text(data):
    if not PdfReader:
        return None, {}, 'pypdf kurulu değil'
    try:
        r = PdfReader(io.BytesIO(data))
    except Exception as e:
        return None, {}, 'PDF okunamadı: %s' % e
    parts = []
    for i, p in enumerate(r.pages[:80]):
        try:
            parts.append('--- Sayfa %d ---\n%s' % (i + 1, p.extract_text() or ''))
        except Exception:
            pass
    return '\n'.join(parts), {'pages': len(r.pages)}, ''


def pdf_pages(data, k=3):
    if not pdfium:
        return []
    out = []
    d = pdfium.PdfDocument(data)
    for i in range(min(k, len(d))):
        im = d[i].render(scale=1.4).to_pil().convert('RGB')
        b = io.BytesIO()
        im.save(b, 'JPEG', quality=80)
        out.append('data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode())
    return out


def convert(name, data, lang):
    ext = name.rsplit('.', 1)[-1].lower() if '.' in name else ''
    res = {'name': name, 'text': '', 'meta': {}, 'pages': [], 'note': ''}
    if ext == 'pdf':
        t, m, err = pdf_text(data)
        if t is None:
            return {'error': err}
        res.update(text=t, meta=m)
        if len(t.strip()) < 40 * min(m.get('pages', 1), 80):
            res['pages'] = pdf_pages(data)
            res['note'] = 'taranmış PDF: sayfalar görüntü olarak eklendi' if res['pages'] else 'PDF metin içermiyor (taranmış olabilir)'
    elif ext in ('docx', 'pptx', 'xlsx', 'odt', 'ods', 'odp', 'epub', 'zip'):
        z = zipfile.ZipFile(io.BytesIO(data))
        if ext == 'docx':
            res['text'] = docx_text(z)
        elif ext == 'pptx':
            res['text'] = pptx_text(z)
        elif ext == 'xlsx':
            res['text'] = xlsx_text(z)
        elif ext in ('odt', 'ods', 'odp'):
            res['text'] = strip_html(z.read('content.xml').decode('utf8', 'ignore'))
        elif ext == 'epub':
            res['text'] = '\n\n'.join(strip_html(z.read(n).decode('utf8', 'ignore')) for n in z.namelist() if n.endswith(('.xhtml', '.html', '.htm')))[:CAP]
        else:
            res['text'] = '\n'.join('%s  (%d bayt)' % (i.filename, i.file_size) for i in z.infolist()[:300])
            res['meta'] = {'files': len(z.infolist())}
    elif ext in ('html', 'htm'):
        res['text'] = strip_html(data.decode('utf8', 'ignore'))
    elif ext == 'rtf':
        res['text'] = re.sub(r'\\[a-z]+-?\d* ?|[{}]', '', data.decode('latin-1', 'ignore'))
    elif ext in ('mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus', 'mp4', 'mkv', 'webm', 'avi', 'mov', 'm4v'):
        t, m, err = transcribe_media(data, name, lang)
        if t is None:
            return {'error': err}
        res.update(text=t, meta=m, note=err)
    else:
        try:
            t = data.decode('utf-8')
        except UnicodeDecodeError:
            t = data.decode('latin-1', 'ignore')
            if sum(ch.isprintable() or ch in '\n\r\t' for ch in t[:2000]) < 0.9 * max(1, len(t[:2000])):
                return {'error': 'desteklenmeyen ikili dosya (.%s)' % ext}
        res['text'] = t
    res['text'] = res['text'][:CAP]
    return res


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in (('Content-Type', 'application/json; charset=utf-8'), ('Access-Control-Allow-Origin', '*'), ('Access-Control-Allow-Headers', '*'), ('Content-Length', str(len(b)))):
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(b)

    def do_OPTIONS(self):
        self._send(200, {})

    def do_GET(self):
        self.route()

    def do_POST(self):
        self.route()

    def route(self):
        if TOKEN and self.headers.get('X-Token') != TOKEN:
            return self._send(403, {'error': 'yetkisiz'})
        u = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(u.query).items()}
        n = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(n) if n else b''
        try:
            p = u.path
            if p == '/health':
                return self._send(200, {'ok': True, 'version': VER, 'features': {'pdf': bool(PdfReader), 'pdfpages': bool(pdfium), 'stt': bool(vosk), 'media': bool(av and vosk)}})
            if p == '/convert':
                return self._send(200, convert(q.get('name', 'file'), body, q.get('lang', 'en')))
            if p == '/stt/prepare':
                if not vosk:
                    return self._send(200, {'state': 'error', 'err': 'vosk kurulu değil (Python çekirdeği eksik derlenmiş olabilir)'})
                return self._send(200, prepare(q.get('lang', 'en')))
            if p == '/stt/feed':
                return self._send(200, feed(q['sid'], q.get('lang', 'en'), body))
            if p == '/stt/end':
                return self._send(200, end(q['sid']))
            self._send(404, {'error': 'yok'})
        except Exception as e:
            self._send(500, {'error': '%s: %s' % (type(e).__name__, e)})


def main():
    global HOME, TOKEN
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8766)
    ap.add_argument('--home')
    ap.add_argument('--token', default='')
    a = ap.parse_args()
    if a.home:
        HOME = a.home
    TOKEN = a.token
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), H)
    print('xyronix-core hazır, port', a.port, flush=True)
    srv.serve_forever()


if __name__ == '__main__':
    main()
