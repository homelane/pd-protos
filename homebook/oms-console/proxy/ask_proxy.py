#!/usr/bin/env python3
"""Local demo proxy for the Homevista OMS Ask surface.

Holds the Anthropic API key on this machine and forwards Messages API calls
from the local preview. Nothing else: no state, no logging of the key, no
storage of questions. The browser runs the tool loop and only ever sends
redacted state (ids, cities, dates, amounts; never names, phones or addresses).

Run:   ANTHROPIC_API_KEY=sk-ant-... python3 proxy/ask_proxy.py
   or  put ANTHROPIC_API_KEY=... in ~/.homevista-oms/proxy.env and run it bare.
Then open http://127.0.0.1:8767/index.html (scripts/demo.sh starts both).
Standard library only; Python 3.9+.
"""
import json, os, sys, time, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get('OMS_PROXY_PORT', '8770'))
API = 'https://api.anthropic.com/v1/messages'
DEFAULT_MODEL = os.environ.get('ANTHROPIC_MODEL', 'claude-sonnet-5')
ENV_FILE = os.path.expanduser('~/.homevista-oms/proxy.env')

def load_key():
    k = os.environ.get('ANTHROPIC_API_KEY')
    if k: return k.strip()
    if os.path.exists(ENV_FILE):
        for line in open(ENV_FILE):
            line = line.strip()
            if line.startswith('ANTHROPIC_API_KEY='): return line.split('=', 1)[1].strip().strip('"').strip("'")
    return None

KEY = load_key()
MOCK = os.environ.get('OMS_PROXY_MOCK') == '1'   # verification only: stands in for the model with a scripted tool loop

def mock_reply(payload):
    """A stand-in that behaves like the model's tool loop so the browser side can be exercised without a key.
    First turn: pick a tool from words in the question. Second turn: write sentences from the tool result."""
    msgs = payload.get('messages', [])
    last = msgs[-1] if msgs else {}
    if isinstance(last.get('content'), list) and any(isinstance(c, dict) and c.get('type') == 'tool_result' for c in last['content']):
        res = next(c for c in last['content'] if c.get('type') == 'tool_result')
        try: r = json.loads(res.get('content') or '{}')
        except Exception: r = {}
        text = r.get('text') or r.get('definition') or r.get('error') or 'The query returned nothing.'
        cites = ', '.join(r.get('cites', [])[:5]) or 'none'
        return {'id': 'mock', 'type': 'message', 'role': 'assistant', 'model': 'mock', 'stop_reason': 'end_turn', 'usage': {'input_tokens': 0, 'output_tokens': 0},
                'content': [{'type': 'text', 'text': '%s (Mock model: this sentence was written from the tool result, not by Claude.)\nCited: %s' % (text, cites)}]}
    q = ''
    for m in reversed(msgs):
        if m.get('role') != 'user': continue
        c = m.get('content', '')
        if isinstance(c, str): q = c; break
        if isinstance(c, list) and any(isinstance(x, dict) and x.get('type') == 'text' for x in c): q = ' '.join(x.get('text', '') for x in c if isinstance(x, dict) and x.get('type') == 'text'); break
    ql = q.lower()
    sys_prompt = payload.get('system', '')
    import re
    ids = re.findall(r'"id":\s*"([A-Za-z]{3}-[A-Z]-\d{10})"', sys_prompt)
    home = next((i for i in ids if i.split('-')[0].lower() in ql or i.lower() in ql), None)
    if not home:
        m = re.search(r'"id":\s*"([^"]+)",\s*"city":\s*"([^"]+)"', sys_prompt)
        pairs = re.findall(r'"id":\s*"([^"]+)",\s*"city":\s*"([^"]+)"', sys_prompt)
        home = next((i for i, c in pairs if c.lower() in ql and ('why' in ql or 'what' in ql or 'is' in ql) and 'which' not in ql), None)
    if 'mean' in ql or 'define' in ql:
        tool = {'type': 'tool_use', 'id': 'toolu_mock1', 'name': 'define_metric', 'input': {'name': 'promise_drift' if 'drift' in ql else 'days_to_breach'}}
    elif home:
        view = 'why' if any(w in ql for w in ['why', 'late', 'behind']) else 'heard' if any(w in ql for w in ['say', 'said', 'kitchen', 'heard']) else 'promise' if 'told' in ql else 'waiting' if 'waiting' in ql else 'standing'
        kw = [w for w in ['kitchen', 'snag', 'wardrobe', 'budget'] if w in ql]
        tool = {'type': 'tool_use', 'id': 'toolu_mock1', 'name': 'run_home_query', 'input': {'home_id': home, 'name': view, 'keywords': kw}}
    else:
        filters = [f for f, ws in [('late', ['late', 'behind']), ('not_told', ['not told', 'not been told']), ('unhappy', ['unhappy', 'frustrated']), ('no_next_touch', ['next touch', 'silent']), ('waiting_on_customer', ['waiting on'])] if any(w in ql for w in ws)]
        name = 'count' if 'how many' in ql else 'not_told' if filters == ['not_told'] else 'disappoint' if 'disappoint' in ql else 'versions' if 'version' in ql else 'list'
        city = next((c for c in ['Pune', 'Patna', 'Hyderabad', 'Bengaluru', 'Chennai'] if c.lower() in ql), None)
        inp = {'name': name, 'filters': filters}
        if city: inp['city'] = city
        tool = {'type': 'tool_use', 'id': 'toolu_mock1', 'name': 'run_book_query', 'input': inp}
    return {'id': 'mock', 'type': 'message', 'role': 'assistant', 'model': 'mock', 'stop_reason': 'tool_use', 'usage': {'input_tokens': 0, 'output_tokens': 0}, 'content': [{'type': 'text', 'text': 'Let me check the ledger.'}, tool]}
ALLOWED_ORIGINS = {'http://127.0.0.1:8767', 'http://localhost:8767', 'null'}

class H(BaseHTTPRequestHandler):
    server_version = 'oms-ask-proxy/1'
    def _cors(self):
        origin = self.headers.get('Origin', '')
        self.send_header('Access-Control-Allow-Origin', origin if origin in ALLOWED_ORIGINS or origin.startswith('http://127.0.0.1') or origin.startswith('http://localhost') else 'http://127.0.0.1:8767')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'content-type')
        self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.send_header('Vary', 'Origin')
    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code); self._cors(); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_GET(self):
        if self.path.startswith('/health'):
            return self._json(200, {'ok': bool(KEY) or MOCK, 'model': 'mock (verification only)' if MOCK and not KEY else DEFAULT_MODEL, 'keyLoaded': bool(KEY), 'mock': MOCK and not KEY, 'hint': None if KEY else 'Set ANTHROPIC_API_KEY in the environment or in ~/.homevista-oms/proxy.env and restart.'})
        self._json(404, {'error': 'not found'})
    def do_POST(self):
        if self.path != '/v1/messages': return self._json(404, {'error': 'not found'})
        n = int(self.headers.get('Content-Length', '0')); raw = self.rfile.read(n)
        try: payload = json.loads(raw or b'{}')
        except Exception: return self._json(400, {'error': 'bad json'})
        if not KEY and MOCK: return self._json(200, mock_reply(payload))
        if not KEY: return self._json(503, {'error': 'no key loaded on the proxy'})
        payload.setdefault('model', DEFAULT_MODEL); payload.setdefault('max_tokens', 1200)
        q = ''
        try:
            first = payload.get('messages', [{}])[0].get('content', '')
            q = first if isinstance(first, str) else next((c.get('text', '') for c in first if isinstance(c, dict) and c.get('type') == 'text'), '')
        except Exception: pass
        t0 = time.time()
        req = urllib.request.Request(API, data=json.dumps(payload).encode(), method='POST', headers={'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01'})
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                data = r.read(); code = r.status
        except urllib.error.HTTPError as e:
            data = e.read(); code = e.code
        except Exception as e:
            return self._json(502, {'error': 'upstream unreachable: %s' % e})
        try: obj = json.loads(data)
        except Exception: obj = {'error': 'upstream returned non-json', 'raw': data[:400].decode('utf-8', 'ignore')}
        stop = obj.get('stop_reason') if isinstance(obj, dict) else None
        used = (obj.get('usage') or {}) if isinstance(obj, dict) else {}
        print('%s  %4dms  %s  in=%s out=%s  %s' % (time.strftime('%H:%M:%S'), int((time.time() - t0) * 1000), (stop or ('HTTP %s' % code)).ljust(9), used.get('input_tokens', '·'), used.get('output_tokens', '·'), (q[:90] + ('…' if len(q) > 90 else '')) if q else '(tool turn)'), flush=True)
        self._json(code, obj)
    def log_message(self, *a): pass

if __name__ == '__main__':
    print('Homevista OMS ask proxy on http://127.0.0.1:%d  model=%s  key=%s%s' % (PORT, DEFAULT_MODEL, 'loaded' if KEY else 'MISSING (set ANTHROPIC_API_KEY)', '  MOCK MODE: scripted stand-in, verification only' if MOCK and not KEY else ''), flush=True)
    print('Forwards only to %s. Sends nothing the page did not send. Ctrl+C to stop.' % API, flush=True)
    try: ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
    except KeyboardInterrupt: sys.exit(0)
