"""Build a browsing-only Taoyuan catalog from an official Attraction snapshot."""
import argparse
from collections import Counter
from pathlib import Path

from import_local_open_data import ASSETS, DATASET, dump, href, snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot_directory', type=Path)
    parser.add_argument('--fetched-at', required=True)
    args = parser.parse_args()
    indexed, receipt = snapshot(args.snapshot_directory, 'Attraction', args.fetched_at)
    places = []
    for identifier, row in sorted(indexed.items()):
        if not row:
            continue
        postal = row.get('PostalAddress') or {}
        if postal.get('CityCode') != '68000' or not postal.get('Town') or not row.get('AttractionName'):
            continue
        try:
            lat, lon = float(row['PositionLat']), float(row['PositionLon'])
        except (KeyError, TypeError, ValueError):
            continue
        if not (24.5 < lat < 25.2 and 120.9 < lon < 121.6):
            continue
        places.append({
            'id': 'tour-' + identifier.lower(), 'name': row['AttractionName'],
            'district': postal['Town'], 'address': postal.get('StreetAddress'),
            'lat': lat, 'lon': lon, 'source': href(row, 'Attraction'),
            'sourceUpdated': row.get('UpdateTime')
        })
    coverage = Counter(place['district'] for place in places)
    if len(coverage) != 13:
        raise SystemExit(f'Expected 13 districts, found {len(coverage)}')
    dump(ASSETS / 'taoyuan-places.json', {
        'sourceURL': DATASET['Attraction'], 'snapshot': receipt, 'districts': dict(sorted(coverage.items())), 'places': places
    })
    print(f'{len(places)} places in {len(coverage)} districts')


if __name__ == '__main__':
    main()
