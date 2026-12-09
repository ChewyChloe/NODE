"""Google Maps facts for one place, read through the Maps Tools MCP endpoint.

Only fields Google returns as structured data are used: the walking distance and duration from
the place's station, the place link and Google's attribution. Hours, ratings and addresses arrive
only inside generated summary prose, so they are not parsed; the app links to Google Maps instead.
The API key stays on the server. Results live in a short in-memory cache and are never written
to disk, because the storage terms for this data have not been reviewed.
"""
import json
import math
import os
import threading
import time
from datetime import datetime, timezone
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError

ENDPOINT = 'https://mapstools.googleapis.com/mcp'
CACHE_SECONDS = 6 * 3600
MATCH_METERS = 400
PER_MINUTE = 20


class DenyRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def configured():
    # GOOGLE_MAPS_KEY_INJECTED marks a sandbox whose egress proxy adds the key header itself.
    return bool(os.environ.get('GOOGLE_MAPS_API_KEY') or os.environ.get('GOOGLE_MAPS_KEY_INJECTED') == '1')


def http_transport(payload):
    headers = {'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream',
               'User-Agent': 'NODE-Corridor-Dev/0.2'}
    key = os.environ.get('GOOGLE_MAPS_API_KEY')
    if key:
        headers['X-Goog-Api-Key'] = key
    request = Request(ENDPOINT, data=json.dumps(payload).encode(), headers=headers)
    with build_opener(DenyRedirect()).open(request, timeout=10) as response:
        raw = response.read(2_000_001)
    if len(raw) > 2_000_000:
        raise ValueError('maps response exceeds local limit')
    text = raw.decode()
    if text.lstrip().startswith('event:') or text.lstrip().startswith('data:'):
        text = next(line[5:] for line in text.splitlines() if line.startswith('data:'))
    return json.loads(text)


def distance_meters(a, b):
    lat1, lat2 = math.radians(a[0]), math.radians(b[0])
    dlat, dlon = lat2 - lat1, math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * 6_371_000 * math.asin(math.sqrt(h))


def seconds_of(duration):
    if not isinstance(duration, str) or not duration.endswith('s'):
        return None
    try:
        value = float(duration[:-1])
    except ValueError:
        return None
    return round(value) if math.isfinite(value) and value >= 0 else None


def safe_url(value):
    return value if isinstance(value, str) and value.startswith('https://') and len(value) < 600 else None


class MapsFacts:
    def __init__(self, transport=http_transport, clock=time.monotonic, now=None, enabled=configured):
        self.transport = transport
        self.clock = clock
        self.now = now or (lambda: datetime.now(timezone.utc))
        self.enabled = enabled
        self.lock = threading.Lock()
        self.cache = {}
        self.calls = []
        self.next_id = 0

    def call(self, name, arguments):
        now = self.clock()
        self.calls = [t for t in self.calls if now - t < 60]
        if len(self.calls) >= PER_MINUTE:
            raise RuntimeError('local-budget')
        self.calls.append(now)
        self.next_id += 1
        reply = self.transport({'jsonrpc': '2.0', 'id': self.next_id, 'method': 'tools/call',
                                'params': {'name': name, 'arguments': arguments}})
        result = reply.get('result') if isinstance(reply, dict) else None
        if not isinstance(result, dict) or result.get('isError'):
            raise RuntimeError('maps-error')
        content = result.get('structuredContent')
        if content is None:
            text = next((part.get('text') for part in result.get('content', []) if part.get('type') == 'text'), None)
            content = json.loads(text) if text else None
        if not isinstance(content, dict):
            raise RuntimeError('maps-shape')
        return content

    def lookup(self, place, station):
        """place and station are entries from local-places.json; both need lat and lon."""
        if not self.enabled():
            return {'status': 'unconfigured'}
        key = (place['id'], station['id'])
        with self.lock:
            hit = self.cache.get(key)
            if hit and hit[0] > self.clock():
                return hit[1]
            try:
                value = self.load(place, station)
            except (HTTPError, URLError, TimeoutError, ValueError, RuntimeError, KeyError, StopIteration):
                value = {'status': 'unavailable'}
            lifetime = CACHE_SECONDS if value['status'] == 'ok' else 60
            if len(self.cache) >= 256:
                self.cache.pop(next(iter(self.cache)))
            self.cache[key] = (self.clock() + lifetime, value)
            return value

    def load(self, place, station):
        here = (place['lat'], place['lon'])
        found = self.call('search_places', {
            'textQuery': place['name'] + ' ' + place.get('district', ''), 'languageCode': 'zh-TW', 'regionCode': 'TW',
            'pageSize': 3,
            'locationBias': {'circle': {'center': {'latitude': here[0], 'longitude': here[1]}, 'radiusMeters': 500}},
        })
        match = None
        for candidate in found.get('places') or []:
            location = candidate.get('location') or {}
            if not isinstance(location.get('latitude'), (int, float)) or not isinstance(candidate.get('id'), str):
                continue
            gap = distance_meters(here, (location['latitude'], location['longitude']))
            if gap <= MATCH_METERS and (match is None or gap < match[0]):
                match = (gap, candidate)
        if match is None:
            # A name hit far from our coordinates may be another branch: show nothing rather than guess.
            return {'status': 'unmatched'}
        candidate = match[1]
        routed = self.call('compute_routes', {
            'origin': {'latLng': {'latitude': station['lat'], 'longitude': station['lon']}},
            'destination': {'placeId': candidate['id']},
            'travelMode': 'WALK',
        })
        route = (routed.get('routes') or [None])[0] or {}
        meters, seconds = route.get('distanceMeters'), seconds_of(route.get('duration'))
        walk = None
        if isinstance(meters, int) and 0 < meters < 20_000 and seconds:
            walk = {'meters': meters, 'seconds': seconds, 'from': station['id']}
        links = candidate.get('googleMapsLinks') or {}
        attribution = candidate.get('attribution') or {}
        return {
            'status': 'ok',
            'source': 'google-maps',
            'retrievedAt': self.now().isoformat(timespec='seconds'),
            'walk': walk,
            'placeUrl': safe_url(links.get('placeUrl')),
            'attribution': {'title': str(attribution.get('title', 'Google Maps'))[:120],
                            'url': safe_url(attribution.get('url'))},
        }


MAPS = MapsFacts()
