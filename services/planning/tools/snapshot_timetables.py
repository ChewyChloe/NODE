"""Build services/planning/data/timetables.json from TDX official timetables.

The TDX key allows 5 calls a minute for every NODE user together, so fixed timetables are fetched
here once and shipped with the Worker; live quota is kept for delay boards and bus arrivals.

    python3 services/planning/tools/snapshot_timetables.py --days 30

Credentials: TDX_CLIENT_ID and TDX_CLIENT_SECRET, or an egress proxy that adds them to the token call.
Takes about (2 * days + 6) / 4.6 minutes. Existing output is replaced only when every call succeeded.
"""
import argparse
import datetime as dt
import gzip
import json
import os
import pathlib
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
    def __init__(self):
        self.token = token()
        self.last = 0.0

    def get(self, path):
        for attempt in range(4):
            time.sleep(max(0.0, self.last + SPACING - time.monotonic()))
            self.last = time.monotonic()
            request = urllib.request.Request(BASE + path, headers={
                'Authorization': 'Bearer ' + self.token, 'Accept-Encoding': 'gzip', 'Accept': 'application/json'})
            try:
                with urllib.request.urlopen(request, timeout=60) as response:
                    raw = response.read()
                    return json.loads(gzip.decompress(raw) if response.headers.get('Content-Encoding') == 'gzip' else raw)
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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--days', type=int, default=30)
    parser.add_argument('--out', default=str(DATA / 'timetables.json'))
    args = parser.parse_args()
    corridors = json.loads((DATA / 'corridors.json').read_text())
    nodes = [node for corridor in corridors.values() for node in corridor['nodes'] if node.get('kind') == 'rail']
    tra = {node['traId'] for node in nodes if node.get('traId')}
    hsr = {node['thsrId'] for node in nodes if node.get('thsrId')}
    routes = {}
    for name in ('taoyuan-transfer.json', 'thsr-transfer.json'):
        for route in json.loads((DATA / name).read_text())['routes']:
            routes[route['routeId']] = route['name']
    client, started = Client(), dt.datetime.now(TAIPEI)
    books = {'tra': {'trains': [], 'days': {}, 'index': {}}, 'thsr': {'trains': [], 'days': {}, 'index': {}}}
    for offset in range(args.days):
        day = (started.date() + dt.timedelta(days=offset)).isoformat()
        payload = client.get(f'/api/basic/v3/Rail/TRA/DailyTrainTimetable/TrainDate/{day}?%24format=JSON')
        if payload['TrainDate'] != day:
            raise SystemExit('unexpected TRA date for ' + day)
        books['tra']['days'][day] = add_day(books['tra'], collect(payload['TrainTimetables'], 'TrainInfo', tra))
        books['tra']['sourceUpdated'] = payload.get('SrcUpdateTime') or payload.get('UpdateTime')
        rows = client.get(f'/api/basic/v2/Rail/THSR/DailyTimetable/TrainDate/{day}?%24format=JSON')
        if any(row['TrainDate'] != day for row in rows):
            raise SystemExit('unexpected THSR date for ' + day)
        books['thsr']['days'][day] = add_day(books['thsr'], collect(rows, 'DailyTrainInfo', hsr))
        print(day, 'TRA', len(books['tra']['days'][day]), 'THSR', len(books['thsr']['days'][day]), flush=True)
    query = urllib.parse.quote(' or '.join(f"RouteUID eq '{uid}'" for uid in sorted(routes)))
    schedule = client.get(f'/api/basic/v2/Bus/Schedule/City/Taoyuan?%24filter={query}&%24format=JSON')
    travel = []
    for uid in sorted(routes):  # this endpoint takes the RouteID (3220), not the public name (132)
        travel += [row for row in client.get('/api/basic/v2/Bus/S2STravelTime/City/Taoyuan/' + uid.removeprefix('TAO') + '?%24format=JSON')
                   if row['RouteUID'] == uid]
    for book in books.values():
        del book['index']
    if not all(books['tra']['days'].values()) or not schedule or {row['RouteUID'] for row in travel} != set(routes):
        raise SystemExit('incomplete provider data; output left unchanged')
    result = {'source': 'TDX 運輸資料流通服務', 'fetchedAt': int(started.timestamp() * 1000), **books,
              'bus': {'schedule': schedule, 'travel': travel}}
    pathlib.Path(args.out).write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n')
    print('trains', len(books['tra']['trains']), len(books['thsr']['trains']), 'bytes', os.path.getsize(args.out))


if __name__ == '__main__':
    main()
