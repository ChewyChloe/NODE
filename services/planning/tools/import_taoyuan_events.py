"""Refresh activities-tourism.json from the MOT Event snapshot and add every ongoing Taoyuan event.

Usage: python3 -I import_taoyuan_events.py Event-json.zip --fetched-at 2026-12-10T12:40:00+08:00
Source: https://media.taiwan.net.tw/XMLReleaseALL_public/v2.0/Zh_tw/Event-json.zip (data.gov.tw/dataset/7778).
Reviewed items already in the file keep their venue/place mapping; New Taipei items stay. No geocoding by name.
"""
import argparse
from datetime import datetime
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[3]
TARGET = ROOT / 'apps/web/assets/data/activities-tourism.json'
DOWNLOAD = 'https://media.taiwan.net.tw/XMLReleaseALL_public/v2.0/Zh_tw/Event-json.zip'
STATUS = {'EventCancelled': 'cancelled', 'EventPostponed': 'postponed', 'EventScheduled': 'scheduled'}


def href(row):
    website = row.get('WebsiteURL')
    return website if isinstance(website, str) and website.startswith('https://') else DOWNLOAD


def refreshed(item, row, fetched):
    return {**item, 'title': row['EventName'], 'start': row['StartDateTime'][:10], 'end': row['EndDateTime'][:10],
            'status': STATUS.get(row['EventStatus'], 'unknown'), 'originalSource': href(row),
            'sourceUpdated': row['UpdateTime'], 'providerWindow': {'from': row['StartDateTime'], 'to': row['EndDateTime']},
            'retrievedAt': fetched}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--fetched-at', required=True)
    args = parser.parse_args()
    fetched = datetime.fromisoformat(args.fetched_at)
    if fetched.tzinfo is None:
        parser.error('fetched-at needs a timezone')
    stamp = fetched.isoformat()
    today = fetched.date().isoformat()
    with zipfile.ZipFile(args.archive) as bundle:
        events = json.loads(bundle.read('EventList.json'))['Events']
    fresh = {row['EventID'].lower(): row for row in events}
    feed = json.loads(TARGET.read_text())
    items = []
    for item in feed['items']:
        row = fresh.get(item['id'].removeprefix('tour-'))
        if row and row['EndDateTime'][:10] >= today:
            items.append(refreshed(item, row, stamp))
    known = {item['id'] for item in items}
    for key, row in sorted(fresh.items(), key=lambda pair: pair[1]['StartDateTime']):
        postal = row.get('PostalAddress') or {}
        if postal.get('City') != '桃園市' or row['EndDateTime'][:10] < today or 'tour-' + key in known:
            continue
        town = postal.get('Town') or ''
        street = postal.get('StreetAddress') or ''
        base = {'id': 'tour-' + key, 'venue': street or town or None, 'placeId': None, 'category': '地方活動',
                'sourceAddress': (town + street) or None, 'region': 'taoyuan',
                'price': '免費' if str(row.get('IsAccessibleForFree')) == '1' else None}
        items.append(refreshed(base, row, stamp))
    for item in items:
        if '376430000a' in item['id']:
            item['region'] = 'taoyuan'
    feed.update({'retrievedAt': stamp, 'items': items})
    TARGET.write_text(json.dumps(feed, ensure_ascii=False, indent=2) + '\n')
    print(len(items), 'items,', sum(item.get('region') == 'taoyuan' for item in items), 'Taoyuan')


if __name__ == '__main__':
    main()
