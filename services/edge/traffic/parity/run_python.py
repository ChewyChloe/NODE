"""Run one scenario (stdin) through the Python planning server and print [status, body, tdx paths]."""
import datetime as real_datetime
import json
from pathlib import Path
import sys
import time
from urllib.parse import unquote_plus

sys.path.insert(0, str(Path(__file__).resolve().parents[3]/'planning'))
scenario = json.load(sys.stdin)
NOW = scenario['now']
time.time = lambda: NOW/1000


class Frozen(real_datetime.datetime):
    @classmethod
    def now(cls, tz=None):
        return real_datetime.datetime.fromtimestamp(NOW/1000, tz)


import server  # noqa: E402
from tdx_client import ProviderFailure  # noqa: E402

server.datetime = Frozen
paths = []


class FakeTDX:
    def get(self, path, ttl):
        paths.append(unquote_plus(path))
        for feed in scenario['tdx']:
            if feed['match'] in path:
                if 'failure' in feed:
                    raise ProviderFailure(*feed['failure'])
                return json.loads(json.dumps(feed['payload'])), feed['retrieved']
        raise ProviderFailure('endpoint', 404)

    def health(self):
        return {'fake': True}


def fake_walk(a, b):
    seconds = 200 + 7*len(a['id']) + 3*len(b['id'])
    return {'status': 'ok', 'mode': 'walk', 'from': a['id'], 'to': b['id'], 'seconds': seconds, 'meters': seconds+150,
            'geometry': {'type': 'LineString', 'coordinates': [[a['lon'], a['lat']], [b['lon'], b['lat']]]},
            'source': 'FOSSGIS / OpenStreetMap', 'retrievedAt': NOW}


server.TDX_CLIENT = FakeTDX()
server.walk = fake_walk
server.weather = lambda node: dict(scenario['weather'])

handler = server.Handler.__new__(server.Handler)
handler.path = scenario['path']
handler.headers = {}
captured = []
handler.send_json = lambda payload, status=200, cookie=None: captured.append((status, payload))
handler.do_GET()
status, body = captured[0]
print(json.dumps([status, body, paths], ensure_ascii=False))
