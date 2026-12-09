"""Add OpenStreetMap walking routes (FOSSGIS foot router) from each place's station where one is missing.

Run from the repository root: python3 services/planning/tools/fill_walks.py
The public router allows about one request a second, so requests are spaced.
"""
import json
import time
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

DATA = Path('apps/web/assets/data/local-places.json')
ROUTER = 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/'


def route(a, b):
    url = f"{ROUTER}{a['lon']},{a['lat']};{b['lon']},{b['lat']}?overview=full&geometries=geojson"
    with urlopen(Request(url, headers={'User-Agent': 'NODE-Corridor-Dev/0.2'}), timeout=20) as response:
        body = json.load(response)
    if body.get('code') != 'Ok' or not body.get('routes'):
        return None
    best = body['routes'][0]
    return round(best['distance']), round(best['duration']), best['geometry']


def main():
    data = json.loads(DATA.read_text(encoding='utf-8'))
    stops = {row['id']: row for row in data['rail'] + data['bus']}
    have = {(w['from'], w['to']) for w in data['walks']}
    today = date.today().isoformat()
    added = 0
    for place in data['places']:
        station = stops.get(place['station'])
        if not station or (station['id'], place['id']) in have:
            continue
        found = route(station, place)
        time.sleep(1.1)
        if not found:
            print('no route', place['id'])
            continue
        meters, seconds, geometry = found
        stamp = int(datetime.now(timezone.utc).timestamp() * 1000)
        base = {'status': 'ok', 'mode': 'walk', 'seconds': seconds, 'meters': meters,
                'source': 'https://routing.openstreetmap.de/about.html', 'retrievedAt': stamp, 'checkedOn': today,
                'license': 'OpenStreetMap ODbL 1.0；FOSSGIS 路由'}
        data['walks'].append({**base, 'from': station['id'], 'to': place['id'], 'geometry': geometry})
        back = {'type': 'LineString', 'coordinates': list(reversed(geometry['coordinates']))}
        data['walks'].append({**base, 'from': place['id'], 'to': station['id'], 'geometry': back})
        added += 1
        print(place['id'], meters, seconds)
    DATA.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print('added', added)


if __name__ == '__main__':
    main()
