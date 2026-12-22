"""Build services/planning/data/timetables.json from TDX official timetables.

The TDX key allows 5 calls a minute for every NODE user together, so fixed timetables are fetched
here once and shipped with the Worker; live quota is kept for delay boards and bus arrivals.

    python3 services/planning/tools/snapshot_timetables.py --days 28

Credentials: TDX_CLIENT_ID and TDX_CLIENT_SECRET, or an egress proxy that adds them to the token call.
Takes about (2 * days + 10) / 4.6 minutes. Existing output is replaced only when every call succeeded.
Answers are kept in --cache, so a run that stops can be repeated and continues where it was (same day only).
THSR publishes about 28 days ahead; the first later date that the provider refuses ends the range.
"""
import argparse
import datetime as dt
import gzip
import hashlib
import json
import os
import pathlib
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = 'https://tdx.transportdata.tw'
DATA = pathlib.Path(__file__).resolve().parents[1] / 'data'
TAIPEI = dt.timezone(dt.timedelta(hours=8))
SPACING = 13  # seconds; the key's limit is 5 calls a minute


def token():
    body = {'grant_type': 'client_credentials'}
    if os.environ.get('TDX_CLIENT_ID') and os.environ.get('TDX_CLIENT_SECRET'):
        body |= {'client_id': os.environ['TDX_CLIENT_ID'], 'client_secret': os.environ['TDX_CLIENT_SECRET']}
    request = urllib.request.Request(BASE + '/auth/realms/TDXConnect/protocol/openid-connect/token',
                                     urllib.parse.urlencode(body).encode())
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)['access_token']


class Client:
    def __init__(self, cache):
        self.token = token()
        self.last = 0.0
        self.cache = cache
        cache.mkdir(parents=True, exist_ok=True)

    def get(self, path):
        saved = self.cache / (hashlib.sha256(path.encode()).hexdigest()[:24] + '.json')
        if saved.exists():
            return json.loads(saved.read_text())
        payload = self.fetch(path)
        partial = saved.with_suffix('.tmp')
        partial.write_text(json.dumps(payload, ensure_ascii=False))
        partial.replace(saved)
        return payload

    def fetch(self, path):
        for attempt in range(4):
            time.sleep(max(0.0, self.last + SPACING - time.monotonic()))
            self.last = time.monotonic()
            request = urllib.request.Request(BASE + path, headers={
                'Authorization': 'Bearer ' + self.token, 'Accept-Encoding': 'gzip', 'Accept': 'application/json'})
            try:
                with urllib.request.urlopen(request, timeout=60) as response:
                    raw = response.read()
                    while raw[:2] == b'\x1f\x8b':  # the fare table arrives compressed twice
                        raw = gzip.decompress(raw)
                    return json.loads(raw)
            except urllib.error.HTTPError as error:
                if error.code not in (429, 500, 502, 503) or attempt == 3:
                    raise
                time.sleep(int(error.headers.get('Retry-After') or 15))
        raise RuntimeError('unreachable')


def seconds(clock):
    hours, minutes = clock.split(':')[:2]
    return int(hours) * 3600 + int(minutes) * 60


def trim(stops, stations):
    """Corridor stops, plus the stop before a midnight rollover so the date change stays visible."""
    keep, previous = set(), None
    for index, stop in enumerate(stops):
        arrival = stop.get('ArrivalTime') or stop['DepartureTime']
        if previous is not None and seconds(arrival) < previous:
            keep |= {index - 1, index}
        if stop['StationID'] in stations:
            keep.add(index)
        previous = seconds(stop.get('DepartureTime') or arrival)
    return [[stops[i]['StopSequence'], stops[i]['StationID'], stops[i].get('ArrivalTime') or '', stops[i].get('DepartureTime') or '']
            for i in sorted(keep)]


def add_day(book, trains):
    """Store each distinct train once; days refer to it by index."""
    day = []
    for number, stops in trains:
        key = json.dumps([number, stops])
        if key not in book['index']:
            book['index'][key] = len(book['trains'])
            book['trains'].append([number, stops])
        day.append(book['index'][key])
    return day


def collect(rows, info_key, stations):
    trains = []
    for row in rows:
        if row[info_key].get('SuspendedFlag'):
            continue
        stops = sorted((s for s in row['StopTimes'] if not s.get('SuspendedFlag')), key=lambda s: s['StopSequence'])
        if sum(s['StationID'] in stations for s in stops) >= 2:
            trains.append([str(row[info_key]['TrainNo']).strip(), trim(stops, stations)])
    return trains


WALK = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/'  # same router as the live service


def adult(fares, cabin=None):
    """Adult one-way prices, as services/edge/traffic/fares.mjs selects them."""
    return [f['Price'] for f in fares if f['FareClass'] == 1 and f['TicketType'] == 1 and cabin in (None, f.get('CabinClass'))]


def walk_pairs(corridors):
    """Every fixed foot leg the planner asks for: venues, stations to bus stops and the way back."""
    pairs = []
    for corridor in corridors.values():
        nodes = {node['id']: node for node in corridor['nodes']}
        pairs += [(nodes[a], nodes[b]) for a, b in corridor['walkPairs']]
    returns = json.loads((DATA / 'return-transfer.json').read_text())
    for key, name in (('taipei-ncu', 'taoyuan-transfer.json'), ('thsr-ncu', 'thsr-transfer.json')):
        station = next(n for n in corridors[key]['nodes'] if n['id'] == returns[key]['station'])
        transfer = json.loads((DATA / name).read_text())
        boarding = {item['boardingStop'] for item in transfer['transfers']}
        pairs += [(station, stop) for stop in transfer['stopPositions'] if stop['id'] in boarding]
        pairs += [(stop, station) for stop in {r['alight']['id']: r['alight'] for r in returns[key]['routes']}.values()]
    return pairs


def foot(a, b):
    url = f"{WALK}{a['lon']},{a['lat']};{b['lon']},{b['lat']}?overview=full&geometries=geojson"
    with urllib.request.urlopen(url, timeout=30) as response:
        payload = json.load(response)
    route = payload['routes'][0]
    if payload['code'] != 'Ok' or route['duration'] <= 0 or route['distance'] <= 0:
        raise SystemExit(f"no foot route {a['id']} > {b['id']}")
    return {'at': [a['lat'], a['lon'], b['lat'], b['lon']], 'from': a['id'], 'to': b['id'],
            'seconds': -int(-route['duration'] // 1), 'meters': round(route['distance']), 'geometry': route['geometry']}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--days', type=int, default=28)
    parser.add_argument('--out', default=str(DATA / 'timetables.json'))
    parser.add_argument('--cache', type=pathlib.Path, default=pathlib.Path(tempfile.gettempdir()) / 'node-timetables')
    args = parser.parse_args()
    corridors = json.loads((DATA / 'corridors.json').read_text())
    nodes = [node for corridor in corridors.values() for node in corridor['nodes'] if node.get('kind') == 'rail']
    tra = {node['traId'] for node in nodes if node.get('traId')}
    hsr = {node['thsrId'] for node in nodes if node.get('thsrId')}
    routes = {}
    for name in ('taoyuan-transfer.json', 'thsr-transfer.json'):
        for route in json.loads((DATA / name).read_text())['routes']:
            routes[route['routeId']] = route['name']
    started = dt.datetime.now(TAIPEI)
    client = Client(args.cache / started.date().isoformat())
    books = {'tra': {'trains': [], 'days': {}, 'index': {}}, 'thsr': {'trains': [], 'days': {}, 'index': {}}}
    query = urllib.parse.quote(' or '.join(f"RouteUID eq '{uid}'" for uid in sorted(routes)))
    schedule = client.get(f'/api/basic/v2/Bus/Schedule/City/Taoyuan?%24filter={query}&%24format=JSON')
    travel = []
    for uid in sorted(routes):  # this endpoint takes the RouteID (3220), not the public name (132)
        travel += [row for row in client.get('/api/basic/v2/Bus/S2STravelTime/City/Taoyuan/' + uid.removeprefix('TAO') + '?%24format=JSON')
                   if row['RouteUID'] == uid]
    fares = {'tra': {}, 'thsr': {}}
    by_type = {}
    for row in client.get('/api/basic/v3/Rail/TRA/ODFare?%24format=JSON')['ODFares']:  # one call holds the whole network
        pair, prices = (row['OriginStationID'], row['DestinationStationID']), adult(row['Fares'])
        if pair[0] in tra and pair[1] in tra and prices:
            # Both ways round the island are listed; the shorter one is what a passenger pays.
            types = by_type.setdefault('>'.join(pair), {})
            types[row['TrainType']] = min(types.get(row['TrainType'], max(prices)), max(prices))
    fares['tra'] = {key: max(types.values()) for key, types in sorted(by_type.items())}
    for a in sorted(hsr):
        for b in sorted(hsr - {a}):
            fares['thsr'][a + '>' + b] = client.get(f'/api/basic/v2/Rail/THSR/ODFare/{a}/to/{b}?%24format=JSON')
    ids = urllib.parse.quote(' or '.join(f"RouteID eq '{uid.removeprefix('TAO')}'" for uid in sorted(routes)))
    fares['bus'] = client.get(f'/api/basic/v2/Bus/RouteFare/City/Taoyuan?%24filter={ids}&%24format=JSON')
    walks = []
    for a, b in walk_pairs(corridors):
        walks.append(foot(a, b))
        time.sleep(1.2)  # the public router allows about one request a second
    for offset in range(args.days):
        day = (started.date() + dt.timedelta(days=offset)).isoformat()
        try:
            payload = client.get(f'/api/basic/v3/Rail/TRA/DailyTrainTimetable/TrainDate/{day}?%24format=JSON')
            rows = client.get(f'/api/basic/v2/Rail/THSR/DailyTimetable/TrainDate/{day}?%24format=JSON')
        except urllib.error.HTTPError as error:
            if error.code == 400 and offset >= 21:
                print(day, 'not published yet; range ends the day before', flush=True)
                break
            raise
        if payload['TrainDate'] != day:
            raise SystemExit('unexpected TRA date for ' + day)
        if any(row['TrainDate'] != day for row in rows):
            raise SystemExit('unexpected THSR date for ' + day)
        books['tra']['days'][day] = add_day(books['tra'], collect(payload['TrainTimetables'], 'TrainInfo', tra))
        books['tra']['sourceUpdated'] = payload.get('SrcUpdateTime') or payload.get('UpdateTime')
        books['thsr']['days'][day] = add_day(books['thsr'], collect(rows, 'DailyTrainInfo', hsr))
        print(day, 'TRA', len(books['tra']['days'][day]), 'THSR', len(books['thsr']['days'][day]), flush=True)
    for book in books.values():
        del book['index']
    if not books['tra']['days'] or not all(books['tra']['days'].values()) or not all(books['thsr']['days'].values()) or not schedule or {row['RouteUID'] for row in travel} != set(routes):
        raise SystemExit('incomplete provider data; output left unchanged')
    result = {'source': 'TDX 運輸資料流通服務', 'fetchedAt': int(started.timestamp() * 1000), **books,
              'bus': {'schedule': schedule, 'travel': travel}, 'fares': fares, 'walks': walks}
    pathlib.Path(args.out).write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print('trains', len(books['tra']['trains']), len(books['thsr']['trains']), 'bytes', os.path.getsize(args.out))


if __name__ == '__main__':
    main()
