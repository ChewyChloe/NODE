"""Average daily TRA gate counts per corridor station, for the station page.

Source: data.gov.tw 8792 臺鐵每日各站點進出站人數 (OGDL 1.0), published monthly, so this is never live crowding.
Usage: python3 station_traffic.py gate.json
"""
import collections
import datetime
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[3]
ASSETS = ROOT / 'apps/web/assets/data'


def main():
    rows = json.loads(pathlib.Path(sys.argv[1]).read_text())
    off = set(json.loads((ROOT / 'services/planning/data/holidays.json').read_text())['weekdaysOff'])
    stations = {s['operatorCode']: s['id'] for s in json.loads((ASSETS / 'local-places.json').read_text())['rail']}
    days = sorted({row['trnOpDate'] for row in rows})[-90:]
    totals = collections.defaultdict(lambda: ([], []))
    for row in rows:
        if row['trnOpDate'] < days[0] or row['staCode'] not in stations:
            continue
        day = datetime.datetime.strptime(row['trnOpDate'], '%Y%m%d').date()
        total = int(row['gateInComingCnt']) + int(row['gateOutGoingCnt'])
        totals[stations[row['staCode']]][day.weekday() > 4 or day.isoformat() in off].append(total)
    if len(totals) != len(stations):
        raise SystemExit('missing stations: ' + str(set(stations.values()) - set(totals)))
    iso = [f'{d[:4]}-{d[4:6]}-{d[6:]}' for d in days]
    result = {'source': '國營臺灣鐵路公司「臺鐵每日各站點進出站人數」', 'sourceURL': 'https://data.gov.tw/dataset/8792',
              'license': '政府資料開放授權條款-第1版', 'from': iso[0], 'until': iso[-1], 'days': len(days),
              'stations': {k: {'weekday': round(sum(a) / len(a)), 'weekend': round(sum(b) / len(b))} for k, (a, b) in totals.items()}}
    (ASSETS / 'station-traffic.json').write_text(json.dumps(result, ensure_ascii=False, indent=1) + '\n')
    print(result)


if __name__ == '__main__':
    main()
