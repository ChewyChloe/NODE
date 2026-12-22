"""Official fares from TDX, attached to scheduled legs. Mirrors services/edge/traffic/fares.mjs.

A fare is only ever copied from the provider; anything missing, malformed or ambiguous leaves the
leg's fare unknown (None).
"""
import json
import re
from urllib.parse import urlencode

from tdx_client import ProviderFailure
from traffic import BUS, RAIL

FARE_TTL = 86400
ADULT, SINGLE, STANDARD = 1, 1, 1


def _is_price(value):
    return isinstance(value, int) and not isinstance(value, bool) and 0 <= value < 10000


def adult_prices(fares, cabin=None):
    if not isinstance(fares, list):
        return []
    return [row['Price'] for row in fares if isinstance(row, dict) and row.get('FareClass') == ADULT
            and row.get('TicketType') == SINGLE and (cabin is None or row.get('CabinClass') == cabin)
            and _is_price(row.get('Price'))]


def _station(row, key):
    if not isinstance(row, dict):
        return None
    if key + 'ID' in row:
        return row[key + 'ID']
    value = row.get(key)
    return value.get('StationID') if isinstance(value, dict) else None


def tra_fare(payload, start, end):
    rows = payload.get('ODFares') if isinstance(payload, dict) else None
    if not isinstance(rows, list):
        return None
    # The table prices both ways round the island; passengers pay the shorter one for their train type.
    by_type = {}
    for row in rows:
        if _station(row, 'OriginStation') != start or _station(row, 'DestinationStation') != end:
            continue
        prices = adult_prices(row.get('Fares'))
        if prices:
            by_type[row.get('TrainType')] = min(by_type.get(row.get('TrainType'), max(prices)), max(prices))
    return {'price': max(by_type.values()), 'basis': 'TRA 成人單程，依最高車種'} if by_type else None


def thsr_fare(payload, start, end):
    if not isinstance(payload, list):
        return None
    prices = [price for row in payload if isinstance(row, dict) and row.get('OriginStationID') == start
              and row.get('DestinationStationID') == end for price in adult_prices(row.get('Fares'), STANDARD)]
    distinct = list(dict.fromkeys(prices))
    return {'price': distinct[0], 'basis': '高鐵成人單程標準車廂'} if len(distinct) == 1 else None


def bus_fare(payload, route_id):
    if not isinstance(payload, list):
        return None
    rows = [row for row in payload if isinstance(row, dict) and row.get('RouteID') == route_id]
    if not rows:
        return None
    if all(row.get('IsFreeBus') in (1, True) and not isinstance(row.get('IsFreeBus'), float) for row in rows):
        return {'price': 0, 'basis': '免費公車'}
    prices = [price for row in rows for key in ('SectionFares', 'ODFares', 'StageFares')
              if isinstance(row.get(key), list) for part in row[key]
              for price in adult_prices(part.get('Fares') if isinstance(part, dict) else None)]
    return {'price': max(prices), 'basis': '公車成人全票，依最高段次'} if prices else None


def _city_route_id(route_uid):
    match = re.match(r'^[A-Z]{3}(.+)$', route_uid or '')
    return match.group(1) if match else None


def apply_fares(client, plan, corridor, transfer):
    """Adds fare, fareBasis and fareCheckedAt to rail and bus legs. Returns (plan, report)."""
    if not plan or not plan.get('edges'):
        return plan, {'status': 'not-requested'}
    nodes = {node['id']: node for node in corridor['nodes']}
    coverage = plan.get('coverage') or {}
    useful = {coverage.get('origin'), coverage.get('destination'), corridor.get('railTransfer', 'zhongli'),
              *(venue['station'] for venue in corridor.get('venues', []))}
    routes = (transfer or {}).get('routes', [])

    def key_for(edge):
        if edge.get('mode') == 'rail':
            if not (edge.get('from') in useful and edge.get('to') in useful):
                return None
            thsr = edge.get('provider') == 'TDX THSR v2'
            field = 'thsrId' if thsr else 'traId'
            a, b = nodes.get(edge.get('from'), {}).get(field), nodes.get(edge.get('to'), {}).get(field)
            return ('thsr' if thsr else 'tra', a, b) if a and b else None
        if edge.get('mode') == 'bus':
            route = next((row for row in routes if row.get('name') == edge.get('providerId')), None)
            route_id = route and _city_route_id(route.get('routeId'))
            return ('bus', route_id) if route_id else None
        return None

    lookups = {}
    for edge in plan['edges']:
        key = key_for(edge)
        if key:
            lookups.setdefault(json.dumps(key), key)
    found, failed = {}, 0
    for text, key in lookups.items():
        kind = key[0]
        if kind == 'tra':
            path = f'{RAIL}ODFare/{key[1]}/to/{key[2]}?%24format=JSON'
        elif kind == 'thsr':
            path = f'/api/basic/v2/Rail/THSR/ODFare/{key[1]}/to/{key[2]}?%24format=JSON'
        else:
            path = BUS + 'RouteFare/City/Taoyuan?' + urlencode({'$filter': f"RouteID eq '{key[1]}'"})
        try:
            payload, retrieved = client.get(path, FARE_TTL)
        except ProviderFailure:
            failed += 1
            continue
        fare = tra_fare(payload, key[1], key[2]) if kind == 'tra' else \
            thsr_fare(payload, key[1], key[2]) if kind == 'thsr' else bus_fare(payload, key[1])
        if fare:
            found[text] = {**fare, 'retrieved': retrieved}
        else:
            failed += 1
    edges = []
    for edge in plan['edges']:
        if edge.get('mode') not in ('rail', 'bus'):
            edges.append(edge)
            continue
        key = key_for(edge)
        fare = found.get(json.dumps(key)) if key else None
        edges.append({**edge, 'fare': fare['price'], 'fareBasis': fare['basis'], 'fareCheckedAt': fare['retrieved']}
                     if fare else {**edge, 'fare': None})
    status = ('partial' if found else 'unavailable') if failed else 'ok'
    return {**plan, 'edges': edges}, {'status': status, 'pairs': len(lookups), 'priced': len(found)}
