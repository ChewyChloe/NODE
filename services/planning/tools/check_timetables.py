"""Decide whether a freshly built timetables.json may replace the published one.

    python3 services/planning/tools/check_timetables.py NEW OLD

Prints every problem and exits 1 when the new file is stale, has gaps, or lost much of what the old file had.
"""
import datetime as dt
import json
import pathlib
import sys

TAIPEI = dt.timezone(dt.timedelta(hours=8))
MIN_DAYS = 21  # the Worker stops using a snapshot after 14 days; the rest is for planning ahead
KEEP = 0.7  # holiday timetables differ, but a day or list this much smaller is a broken answer


def problems(new, old, now):
    """Every reason not to publish `new`; an empty list means it is good."""
    found = []
    fetched = dt.datetime.fromtimestamp(new['fetchedAt'] / 1000, TAIPEI)
    if not dt.timedelta(0) <= now - fetched < dt.timedelta(days=1):
        found.append(f'fetchedAt {fetched.isoformat()} is not within the last day')
    for kind in ('tra', 'thsr'):
        days, before = new[kind]['days'], old[kind]['days']
        wanted = [(fetched.date() + dt.timedelta(days=i)).isoformat() for i in range(max(MIN_DAYS, len(days)))]
        if sorted(days) != wanted:
            found.append(f'{kind}: expected at least {MIN_DAYS} days in a row from {wanted[0]}, got {len(days)}')
        floor = KEEP * min(map(len, before.values()))
        found += [f'{kind}: only {len(trains)} trains on {day}' for day, trains in sorted(days.items()) if len(trains) < floor]
        count = len(new[kind]['trains'])
        if any(not 0 <= index < count for trains in days.values() for index in trains):
            found.append(f'{kind}: a day refers to a train that is not listed')

    def routes(book):
        return {row['RouteUID'] for row in book['bus']['schedule']}

    if routes(old) - routes(new):
        found.append(f'bus: missing routes {sorted(routes(old) - routes(new))}')
    for name, pick in {'bus schedule': lambda b: b['bus']['schedule'], 'bus travel times': lambda b: b['bus']['travel'],
                       'walks': lambda b: b['walks'], 'TRA fares': lambda b: b['fares']['tra'],
                       'THSR fares': lambda b: b['fares']['thsr'], 'bus fares': lambda b: b['fares']['bus']}.items():
        if not pick(new) or len(pick(new)) < KEEP * len(pick(old)):
            found.append(f'{name}: {len(pick(new))} entries, previously {len(pick(old))}')
    found += [f'THSR fares: no answer for {pair}' for pair, rows in new['fares']['thsr'].items() if not rows]
    return found


def main():
    new, old = (json.loads(pathlib.Path(path).read_text()) for path in sys.argv[1:3])
    found = problems(new, old, dt.datetime.now(TAIPEI))
    for problem in found:
        print('PROBLEM', problem)
    if found:
        raise SystemExit(1)
    days = sorted(new['tra']['days'])
    print('ok', days[0], 'to', days[-1])


if __name__ == '__main__':
    main()
