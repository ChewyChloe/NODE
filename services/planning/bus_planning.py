"""Conservative scheduled bus legs from official departures and adjacent-stop estimates."""
from datetime import datetime
import json
from pathlib import Path
from urllib.parse import urlencode

from tdx_client import ProviderFailure
from traffic import BUS, ZONE, _seconds
# Official timetables: cached 50 min and valid 60 min (mirrors services/edge/traffic).
HOLIDAYS=frozenset(json.loads((Path(__file__).parent/'data'/'holidays.json').read_text())['weekdaysOff'])
DAILY_TTL=3000
SCHEDULE_VALID_MS=3600000

TRANSPORT_MARGIN_SECONDS = 300
TRAVEL_MAX_AGE = 86400000
WALK_MAX_AGE = 15*86400000  # fixed foot legs; outlives the 14-day timetable snapshot


def instant(value):
    dt=datetime.fromisoformat(value)
    if dt.tzinfo is None:
        raise ValueError('time zone missing')
    return int(dt.timestamp()*1000)


def identity(row):
    return row['RouteUID'],row['SubRouteUID'],row['Direction']


def run_seconds(entries, from_id, to_id, departure):
    weekday=(departure.weekday()+1)%7
    matches=[]
    for group in entries:
        if group['Weekday'] not in (weekday,99) or not group['StartHour']<=departure.hour<=group['EndHour']:
            continue
        specifics=group['Weekday']==weekday
        segments=[row.get('RunTime') for row in group['S2STimes']
                  if (row['FromStopID'],row['ToStopID'])==(from_id,to_id)]
        if len(segments)==1 and type(segments[0]) is int and 0<segments[0]<=3600:
            matches.append((specifics,segments[0]))
    if not matches:
        return None
    priority=any(specific for specific,_ in matches)
    values={value for specific,value in matches if specific==priority}
    return next(iter(values)) if len(values)==1 else None


def build_bus_edges(transfer, schedule, profile, service_day, retrieved, now):
    """The supplied route snapshot preserves provider StopID independently of StopUID."""
    # Service days name weekdays only, so a weekday national holiday has no confirmed timetable.
    if service_day in HOLIDAYS:
        return [],['holiday-schedule-unconfirmed']
    start=datetime.fromisoformat(service_day+'T00:00:00+08:00')
    weekday=start.strftime('%A')
    start_ms=int(start.timestamp()*1000)
    routes={(r['routeId'],r['subRouteId'],r['direction']):r for r in transfer['routes']}
    travel={}
    for row in profile:
        key=identity(row)
        travel[key]=None if key in travel else row
    walks={r['boardingStop']:r.get('walk',{}) for r in transfer['transfers']}
    edges=[]
    reasons=[]
    for row in schedule:
        try:
            key=identity(row)
            selected=routes.get(key)
            if not selected:
                continue
            model=travel.get(key)
            if not model or not 0<=now-model['retrievedAt']<TRAVEL_MAX_AGE:
                reasons.append(selected['name']+':travel-time-stale-or-missing')
                continue
            stops=selected['stops']
            boarding=stops[0]
            destination=selected.get('campusStop',transfer.get('campusStop'))
            indexes=[i for i,stop in enumerate(stops) if stop['id']==destination]
            if len(indexes)!=1 or indexes[0]==0:
                continue
            stop_pairs=list(zip(stops[:indexes[0]],stops[1:indexes[0]+1]))
            foot=walks.get(boarding['id'],{})
            if (foot.get('status')!='ok' or foot.get('to')!=boarding['id'] or
                not 0<=now-foot.get('retrievedAt',0)<WALK_MAX_AGE or
                type(foot.get('seconds')) is not int or foot['seconds']<=0 or
                type(foot.get('meters')) is not int or foot['meters']<=0):
                reasons.append(selected['name']+':transfer-walk-missing')
                continue
            board_id='bus:'+boarding['id']
            route_edges=[]
            for item in row['Timetables']:
                if item['ServiceDay'].get(weekday)!=1:
                    continue
                times=[stop for stop in item['StopTimes'] if stop['StopUID']==boarding['id']
                       and stop['StopSequence']==boarding['sequence']]
                if len(times)!=1:
                    continue
                departure=start_ms+_seconds(times[0]['DepartureTime'])*1000
                cursor=departure
                for left,right in stop_pairs:
                    seconds=run_seconds(model['TravelTimes'],left['providerStopId'],right['providerStopId'],
                                        datetime.fromtimestamp(cursor/1000,ZONE))
                    if seconds is None:
                        break
                    cursor+=seconds*1000
                else:
                    route_edges.append({
                        'id':':'.join((key[0],str(key[2]),service_day,item['TripID'])),
                        'from':board_id,'to':'ncu','mode':'bus','status':'on-time','provider':'TDX Bus v2',
                        'providerId':selected['name'],'fromLabel':boarding['name'],'toLabel':stops[indexes[0]]['name'],'depart':departure,'arrive':cursor,
                        'evidenceStatus':'ESTIMATED','retrievedAt':retrieved,
                        'sourceUpdated':row.get('UpdateTime'), 'travelSourceUpdated':model.get('UpdateTime'),
                        'validUntil':min(retrieved+SCHEDULE_VALID_MS,model['retrievedAt']+TRAVEL_MAX_AGE,foot['retrievedAt']+WALK_MAX_AGE)
                    })
            if route_edges:
                walking={'from':foot['from'],'to':board_id,'mode':'walk','seconds':foot['seconds'],'meters':foot['meters'],
                         'toLabel':boarding['name'],'provider':foot.get('source'),'retrievedAt':foot['retrievedAt']}
                if not any(e['mode']=='walk' and e['to']==board_id for e in edges):
                    edges.append(walking)
                edges.extend(route_edges)
            else:
                reasons.append(selected['name']+':no-matching-service-window')
        except (KeyError,ValueError,TypeError,AttributeError):
            reasons.append('invalid-schedule-or-identifiers')
    return edges,reasons


def scheduled_connection(client, transfer, profiles, rail, day, now):
    codes=sorted({route['routeId'] for route in transfer['routes']})
    path=BUS+'Schedule/City/Taoyuan?'+urlencode({'$filter':' or '.join(f"RouteUID eq '{code}'" for code in codes)})
    try:
        fresh_profiles=[row for row in profiles if row['RouteUID'] in codes and 0<=now-row['retrievedAt']<TRAVEL_MAX_AGE]
        fresh_codes={row['RouteUID'] for row in fresh_profiles}
        for route in {route['routeId']:route for route in transfer['routes']}.values():
            code=route['routeId']
            if code in fresh_codes:
                continue
            route_id=next((row['RouteID'] for row in profiles if row['RouteUID']==code),route['name'])
            updates,checked=client.get(BUS+'S2STravelTime/City/Taoyuan/'+route_id,3600)
            if not isinstance(updates,list):
                raise ValueError('invalid travel profiles')
            fresh_profiles.extend({**row,'retrievedAt':checked} for row in updates if row.get('RouteUID')==code)
        rows,retrieved=client.get(path,DAILY_TTL)
        if not isinstance(rows,list):
            raise ValueError('invalid bus schedule')
        edges,reasons=build_bus_edges(transfer,rows,fresh_profiles,day,retrieved,max(now,retrieved))
    except ProviderFailure as error:
        return None,error.status()
    except (ValueError,TypeError,KeyError):
        return None,{'status':'unavailable','reason':'schema'}
    buses=[edge for edge in edges if edge['mode']=='bus']
    if not buses:
        return None,{'status':'incomplete','reasons':reasons}
    return ({**rail,'coverage':{**rail['coverage'],'destination':'ncu'},
            'provider':rail['provider']+' + TDX Bus v2',
            'asOf':max(rail['asOf'],retrieved),
            'validUntil':min(rail['validUntil'],*(edge['validUntil'] for edge in buses)),
            'edges':[*rail['edges'],*edges],
            'transportMarginSeconds':TRANSPORT_MARGIN_SECONDS,'estimatedTransfer':True,
            'recheckBefore':'departure-and-transfer'},
           {'status':'verified-inputs','edges':len(buses),'reasons':reasons})


def add_observed_bus_connections(client, graph, transfer, now):
    """Offer matched bus observations alongside scheduled legs with a verified boarding walk."""
    from traffic import bus_vehicle_window

    known_routes = []
    filters = []
    for route in transfer['routes']:
        boarding = route['stops'][0]
        alighting_id = route.get('campusStop', transfer.get('campusStop'))
        stop_ids = tuple(stop['id'] for stop in route['stops'])
        if not alighting_id or alighting_id not in stop_ids:
            continue
        board_node = 'bus:' + boarding['id']
        if not any(edge['mode'] == 'walk' and edge['to'] == board_node for edge in graph['edges']):
            continue
        key = route['routeId'], route['subRouteId'], route['direction']
        alighting = next(stop for stop in route['stops'] if stop['id'] == alighting_id)
        known_routes.append((route, key, stop_ids, boarding, alighting))
        filters.append(f"(RouteUID eq '{key[0]}' and SubRouteUID eq '{key[1]}' and Direction eq {key[2]} "
                       f"and (StopUID eq '{boarding['id']}' or StopUID eq '{alighting_id}'))")
    if not filters:
        return graph, {'status': 'missing-transfer-walk'}
    path = BUS+'EstimatedTimeOfArrival/City/Taoyuan?'+urlencode({'$filter': ' or '.join(filters)})
    try:
        rows, retrieved = client.get(path, 30)
    except ProviderFailure as error:
        return graph, error.status()
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        return graph, {'status': 'unavailable', 'reason': 'schema'}

    edges = []
    for route, key, stop_ids, boarding, alighting in known_routes:
        window = bus_vehicle_window(rows, (key, stop_ids), boarding['id'], alighting['id'], max(now, retrieved))
        if window is None:
            continue
        edges.append({**window, 'id': f"observed:{key[0]}:{key[1]}:{key[2]}:{window['depart']}",
                      'from': 'bus:'+boarding['id'], 'to': 'ncu', 'mode': 'bus', 'status': 'on-time',
                      'provider': 'TDX Bus N1', 'providerId': route['name'], 'retrievedAt': retrieved,
                      'fromLabel': boarding['name'], 'toLabel': alighting['name']})

    receipt = {'status': 'sampled', 'rows': len(rows), 'matchedConnections': len(edges),
               'retrievedAt': retrieved}
    if not edges:
        return graph, receipt
    return ({**graph, 'edges': [*graph['edges'], *edges],
             'validUntil': min(graph['validUntil'], *(edge['validUntil'] for edge in edges))}, receipt)
