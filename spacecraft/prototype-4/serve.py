"""Serve SpaceCraft v4 (prototype-4/app) on this Mac only (http://localhost:5210/editor.html).

v3's serve-spacecraft.py with four lines changed: it serves app/ (v3 forked, with the agent), on port 5210,
keeps its own homes and plans library in .data/library/ (apart from v3's), and answers the page's
../spacecraft-claude-key.js from the SpaceCraft Alterego folder (the one key, shared with v3).

Two libraries, each record one JSON file, outside app/ (they hold customer names and plans):
  homes  .data/library/spacecraft-homes/   homes done (js/homes.js)
  plans  .data/library/spacecraft-plans/   confirmed floor plans and what designs on them taught (js/planlib.js)
  GET  /api/<library>          the index: each record's summary, newest first
  GET  /api/<library>/<id>     one record in full
  POST /api/<library>          save a record (JSON body; its "id" decides the file, a new save of the same
                               id replaces it and adds to its history)

And a queue the journey player (Protos `npm run journey`) drives an open SpaceCraft tab with, kept in memory:
  POST /api/journey/do      {step, args, mode}: queued; answers {id}
  GET  /api/journey/next    the open tab takes the oldest step waiting (js/journey.js polls it)
  POST /api/journey/done    {id, ok, result, error}: the tab's answer
  GET  /api/journey/result?id=N   queued | running | done (with the answer) | no-tab (nobody took it in 5 s)

Run:  python3 serve.py        (or pass another port: python3 serve.py 5212)
A throwaway copy for a dry run: SC_LIBRARY_ROOT=<folder with spacecraft-homes/ and spacecraft-plans/> python3 serve.py 5297,
and open editor.html?ledger=http://127.0.0.1:<the throwaway ledger's port>.
Listens on 127.0.0.1 only, so nothing outside this Mac can reach it. Scripts are sent uncached,
so a normal reload always picks up changes.
"""
import errno
import functools
import http.server
import json
import os
import re
import sys
import threading
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, 'app')
KEY_FILE = os.path.join(os.path.dirname(HERE), 'spacecraft-claude-key.js')   # the one key, shared with v3
# SC_LIBRARY_ROOT: a folder holding spacecraft-homes/ and spacecraft-plans/ to use instead (a throwaway copy for a dry run)
LIB_ROOT = os.environ.get('SC_LIBRARY_ROOT') or os.path.join(HERE, '.data', 'library')   # v4's own homes and plans, apart from v3's
LIBS = {'homes': os.path.join(LIB_ROOT, 'spacecraft-homes'), 'plans': os.path.join(LIB_ROOT, 'spacecraft-plans')}
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5210
SAFE_ID = re.compile(r'^[a-z0-9][a-z0-9-]{0,120}$')


def rec_path(lib, rid):
    return os.path.join(LIBS[lib], rid + '.json') if lib in LIBS and SAFE_ID.match(rid or '') else None


# the journey player's steps for the open tab: [{id, step, args, mode, status, at, takenAt, ok, result, error}]
JOURNEY = []
JOURNEY_LOCK = threading.Lock()
JOURNEY_SEQ = [0]


def journey_view(c):
    out = {k: c.get(k) for k in ('id', 'step', 'args', 'mode', 'status', 'ok', 'result', 'error')}
    if c['status'] == 'queued' and time.time() - c['at'] > 5:
        out['status'] = 'no-tab'                                     # nobody took it: no SpaceCraft tab open
    return out


def lib_of(path):
    # /api/homes -> ('homes', None); /api/plans/<id> -> ('plans', id)
    parts = path.strip('/').split('/')
    if len(parts) >= 2 and parts[0] == 'api' and parts[1] in LIBS:
        return parts[1], (parts[2] if len(parts) > 2 else None)
    return None, None


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # editor.html asks for ../spacecraft-claude-key.js; above the server root that is /spacecraft-claude-key.js
        if path.split('?', 1)[0].split('#', 1)[0] == '/spacecraft-claude-key.js':
            return KEY_FILE
        return super().translate_path(path)

    # ---- the library of homes done
    def send_json(self, code, obj):
        body = json.dumps(obj).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        try:
            return json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode('utf-8'))
        except Exception:
            return None

    # ---- the journey player's queue
    def journey_get(self, path, query):
        with JOURNEY_LOCK:
            if path == '/api/journey/next':
                c = next((c for c in JOURNEY if c['status'] == 'queued'), None)
                if c:
                    c['status'], c['takenAt'] = 'running', time.time()
                return self.send_json(200, {'ok': True, 'cmd': c and {k: c[k] for k in ('id', 'step', 'args', 'mode')}})
            if path == '/api/journey/result':
                m = re.search(r'(?:^|&)id=(\d+)', query)
                c = m and next((c for c in JOURNEY if c['id'] == int(m.group(1))), None)
                return self.send_json(200, journey_view(c)) if c else self.send_json(404, {'ok': False, 'reason': 'no such step'})   # ok: the step's, once done
            if path == '/api/journey':
                return self.send_json(200, {'ok': True, 'steps': [journey_view(c) for c in JOURNEY[-20:]]})
        return self.send_json(404, {'ok': False})

    def journey_post(self, path):
        b = self.read_json()
        if not isinstance(b, dict):
            return self.send_json(400, {'ok': False, 'reason': 'send JSON'})
        with JOURNEY_LOCK:
            if path == '/api/journey/do':
                if not isinstance(b.get('step'), str):
                    return self.send_json(400, {'ok': False, 'reason': 'step: a name, e.g. open, trace, reveal'})
                JOURNEY_SEQ[0] += 1
                JOURNEY.append({'id': JOURNEY_SEQ[0], 'step': b['step'], 'args': b.get('args') or {}, 'mode': b.get('mode') or 'auto',
                                'status': 'queued', 'at': time.time(), 'ok': None, 'result': None, 'error': None})
                del JOURNEY[:-100]
                return self.send_json(200, {'ok': True, 'id': JOURNEY_SEQ[0]})
            if path == '/api/journey/done':
                c = next((c for c in JOURNEY if c['id'] == b.get('id')), None)
                if not c:
                    return self.send_json(404, {'ok': False, 'reason': 'no such step'})
                c.update(status='done', ok=bool(b.get('ok')), result=b.get('result'), error=b.get('error'))
                return self.send_json(200, {'ok': True})
        return self.send_json(404, {'ok': False})

    def do_GET(self):
        path, _, query = self.path.partition('?')
        if path.startswith('/api/journey'):
            return self.journey_get(path, query)
        lib, rid = lib_of(self.path.split('?', 1)[0])
        if lib and not rid:
            rows, folder = [], LIBS[lib]
            if os.path.isdir(folder):
                for name in os.listdir(folder):
                    if not name.endswith('.json'):
                        continue
                    try:
                        with open(os.path.join(folder, name), encoding='utf-8') as f:
                            rec = json.load(f)
                        rows.append(dict(rec.get('summary') or {}, id=rec.get('id'), savedAt=rec.get('savedAt'), saves=len(rec.get('history') or [])))
                    except Exception:
                        pass
            rows.sort(key=lambda r: r.get('savedAt') or '', reverse=True)
            return self.send_json(200, {'ok': True, lib: rows})
        if lib:
            p = rec_path(lib, rid)
            if not p or not os.path.isfile(p):
                return self.send_json(404, {'ok': False, 'reason': 'not in the library'})
            with open(p, encoding='utf-8') as f:
                return self.send_json(200, json.load(f))
        return super().do_GET()

    def do_POST(self):
        if self.path.split('?', 1)[0].startswith('/api/journey'):
            return self.journey_post(self.path.split('?', 1)[0])
        lib, rid = lib_of(self.path.split('?', 1)[0])
        if not lib or rid:
            return self.send_json(404, {'ok': False})
        try:
            rec = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode('utf-8'))
        except Exception:
            return self.send_json(400, {'ok': False, 'reason': 'send a home as JSON'})
        p = rec_path(lib, rec.get('id'))
        if not p:
            return self.send_json(400, {'ok': False, 'reason': 'id: lower-case letters, digits and hyphens'})
        os.makedirs(LIBS[lib], exist_ok=True)
        history = []
        if os.path.isfile(p):
            try:
                with open(p, encoding='utf-8') as f:
                    history = json.load(f).get('history') or []
            except Exception:
                pass
        rec['savedAt'] = time.strftime('%Y-%m-%dT%H:%M:%S')
        history.append({'at': rec['savedAt'], 'payable': (rec.get('quote') or {}).get('payable'), 'units': (rec.get('summary') or {}).get('units'), 'version': rec.get('version')})
        rec['history'] = history[-50:]
        tmp = p + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(rec, f)
        os.replace(tmp, p)
        return self.send_json(200, {'ok': True, 'id': rec['id'], 'savedAt': rec['savedAt'], 'saves': len(rec['history'])})

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


def already_serving_key():
    # is the program on PORT this script (editor.html AND the key at the root), or something else?
    def ok(path):
        try:
            with urllib.request.urlopen(f'http://127.0.0.1:{PORT}/{path}', timeout=2) as r:
                return r.status == 200
        except Exception:
            return False
    if not (ok('editor.html') and ok('spacecraft-claude-key.js')):
        return False
    return 'current' if ok('api/plans') else 'older'


if __name__ == '__main__':
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    try:
        httpd = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Handler, directory=ROOT))
    except OSError as e:
        if e.errno != errno.EADDRINUSE:
            raise
        running = already_serving_key()
        if running == 'current':
            print(f'SpaceCraft is already running: http://localhost:{PORT}/editor.html')
            sys.exit(0)
        if running == 'older':
            print(f'An older SpaceCraft server is running on {PORT} (without the plans library). Stop it, then run this again.')
            sys.exit(1)
        print(f'Port {PORT} is taken by another program (often a plain "python3 -m http.server {PORT}").')
        print(f'Stop it, or run this on another port: python3 serve-spacecraft.py {PORT + 1}')
        sys.exit(1)
    print(f'SpaceCraft: http://localhost:{PORT}/editor.html  (Ctrl+C to stop)' + (f'  libraries in {LIB_ROOT}' if LIB_ROOT != HERE else ''))
    httpd.serve_forever()
