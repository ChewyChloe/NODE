"""Serve the existing Web App and read-only corridor evidence from one local origin."""
import argparse
from datetime import date, datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote
from zoneinfo import ZoneInfo

from providers import tdx, walk, weather

ROOT = Path(__file__).resolve().parents[2]
CORRIDORS = json.loads((Path(__file__).parent/'data/corridors.json').read_text(encoding='utf-8'))


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == '/api/corridors':
            return self.send_json({key:{name:corridor[name] for name in ('name','nodes','defaults','venues')}
                                   for key,corridor in CORRIDORS.items()})
        if url.path == '/api/corridor-evidence':
            query = parse_qs(url.query)
            corridor = CORRIDORS.get(query.get('id',[''])[0])
            if corridor is None:
                return self.send_json({'error':'unknown corridor'},404)
            today = datetime.now(ZoneInfo('Asia/Taipei')).date()
            try:
                day = date.fromisoformat(query.get('date',[today.isoformat()])[0]).isoformat()
            except ValueError:
                return self.send_json({'error':'invalid date'},400)
            nodes = {node['id']:node for node in corridor['nodes']}
            evidence = {
                'transit':tdx(corridor,day),
                'walks':[walk(nodes[a],nodes[b]) for a,b in corridor['walkPairs']],
                'weather':weather(nodes[corridor['defaults']['weather']]),
                'venues':corridor['venues'],
                'planning':{'source':'unavailable','complete':False,'edges':[],'places':[]},
            }
            return self.send_json(evidence)
        if not url.path.startswith('/apps/web/'):
            self.send_error(404)
            return
        # Work from the Web root only, including when the request contains traversal.
        target = (ROOT / unquote(url.path).lstrip('/')).resolve()
        if not target.is_relative_to((ROOT/'apps/web').resolve()):
            self.send_error(404)
            return
        if url.path in ('/apps/web/','/apps/web/index.html'):
            body = target if target.is_file() else target/'index.html'
            raw = body.read_bytes().replace(b'<body>',b'<body data-planning>',1)
            return self.send_data(raw,'text/html; charset=utf-8')
        super().do_GET()

    def do_HEAD(self):
        self.send_error(405)

    def list_directory(self, path):
        self.send_error(404)
        return None

    def send_json(self, payload, status=200):
        raw = json.dumps(payload,ensure_ascii=False,allow_nan=False).encode()
        self.send_data(raw,'application/json; charset=utf-8',status)

    def send_data(self, raw, content_type, status=200):
        self.send_response(status)
        self.send_header('Content-Type',content_type)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8080)
    options = parser.parse_args()
    with ThreadingHTTPServer(('127.0.0.1',options.port),partial(Handler,directory=str(ROOT))) as server:
        print(f'NODE planning on port {server.server_port}',flush=True)
        server.serve_forever()
