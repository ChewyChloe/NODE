"""Provider normalization. Scheduled rail evidence is isolated from real-time route feasibility."""
from datetime import date, datetime, timedelta
import re
from zoneinfo import ZoneInfo

from tdx_client import ProviderFailure
# Official timetables: cached 50 min and valid 60 min (mirrors services/edge/traffic).
DAILY_TTL=3000
SCHEDULE_VALID_MS=3600000

ZONE=ZoneInfo('Asia/Taipei')
RAIL='/api/basic/v3/Rail/TRA/'
BUS='/api/basic/v2/Bus/'
CLOCK=re.compile(r'^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$')


def _seconds(value):
    if not isinstance(value,str) or not (match:=CLOCK.fullmatch(value)):
        raise ValueError('invalid timetable clock')
    h,m,s=match.groups()
    return int(h)*3600+int(m)*60+int(s or 0)


def normalize_rail(payload,day,stations,origin,destination,retrieved):
    """Use only trains stopping in order at both requested stations. No arrival is called live."""
    if payload.get('TrainDate')!=day:
        raise ValueError('wrong service date')
    rows=payload['TrainTimetables']
    if not isinstance(rows,list):
        raise ValueError('invalid rail response')
    start=datetime.combine(date.fromisoformat(day),datetime.min.time(),ZONE)
    edges=[]
    rejected=0
    trains=set()
    for item in rows:
        try:
            info=item['TrainInfo']
            train=str(info['TrainNo']).strip()
            if not train or info['SuspendedFlag'] not in (0,1):
                raise ValueError('invalid train status')
            # Railway stop flag applies per stop and the train flag applies to the whole service.
            if info['SuspendedFlag'] or train in trains:
                continue
            stops=sorted(item['StopTimes'],key=lambda stop:stop['StopSequence'])
            if not stops or len({stop['StopSequence'] for stop in stops})!=len(stops):
                raise ValueError('ambiguous stop times')
            events=[]
            previous=None
            offset=0
            for index,stop in enumerate(stops):
                if stop['SuspendedFlag'] not in (0,1):
                    raise ValueError('unknown stop status')
                arrival=_seconds(stop.get('ArrivalTime') or (stop.get('DepartureTime') if index==0 else None))
                departure=_seconds(stop.get('DepartureTime') or (stop.get('ArrivalTime') if index==len(stops)-1 else None))
                if previous is not None and arrival<previous:
                    if previous-arrival<12*3600 or offset:
                        raise ValueError('invalid stop order')
                    offset=86400
                if departure<arrival:
                    if arrival-departure<12*3600 or offset:
                        raise ValueError('invalid departure')
                    depart_offset=86400
                else:
                    depart_offset=offset
                station=stations.get(str(stop['StationID']))
                if station and not stop['SuspendedFlag']:
                    events.append((station,arrival+offset,departure+depart_offset))
                previous=departure
                offset=depart_offset
            route=[name for name,_,_ in events]
            if origin not in route or destination not in route or route.index(origin)>=route.index(destination):
                continue
            events=events[route.index(origin):route.index(destination)+1]
            trains.add(train)
            for i,(first,_,departure) in enumerate(events):
                for last,arrival,_ in events[i+1:]:
                    if first==last or arrival<=departure:
                        continue
                    begin=start+timedelta(seconds=departure)
                    end=start+timedelta(seconds=arrival)
                    edges.append({'id':day+':'+train,'provider':'TDX TRA v3','providerId':train,
                        'from':first,'to':last,'mode':'rail','depart':int(begin.timestamp()*1000),'arrive':int(end.timestamp()*1000),
                        'status':'on-time','evidenceStatus':'SCHEDULED','retrievedAt':retrieved,'serviceDate':day,
                        'validUntil':retrieved+SCHEDULE_VALID_MS,'sourceUpdated':payload.get('SrcUpdateTime') or payload.get('UpdateTime')})
        except (KeyError,ValueError,TypeError,AttributeError):
            rejected+=1
    report={'status':'verified-sample' if edges else 'empty','http':200,'sampleCount':len(rows),
            'acceptedTrains':len(trains),'rejectedRows':rejected,'retrievedAt':retrieved,
            'fields':['TrainDate','TrainInfo.TrainNo','TrainInfo.SuspendedFlag','StopTimes.StationID',
                       'StopTimes.StopSequence','StopTimes.ArrivalTime','StopTimes.DepartureTime','StopTimes.SuspendedFlag']}
    return report,edges


def thsr_schedule(payload,day):
    if not isinstance(payload,list) or any(not isinstance(row,dict) or row.get('TrainDate')!=day for row in payload):
        raise ValueError('invalid THSR service date')
    return {'TrainDate':day,'TrainTimetables':[
        {'TrainInfo':{'TrainNo':row['DailyTrainInfo']['TrainNo'],'SuspendedFlag':0},
         'StopTimes':[{**stop,'SuspendedFlag':0} for stop in row['StopTimes']]}
        for row in payload
    ]}


def rail_evidence(client,corridor,day,origin,destination):
    high_speed=any(node.get('thsrId') for node in corridor['nodes'])
    provider_key='thsrId' if high_speed else 'traId'
    reverse={node['id']:node.get(provider_key) for node in corridor['nodes'] if node['kind']=='rail'}
    if not reverse.get(origin) or not reverse.get(destination):
        return {'status':'missing-transfer'},None
    first,last=reverse[origin],reverse[destination]
    path=('/api/basic/v2/Rail/THSR/DailyTimetable/TrainDate/'+day if high_speed
          else RAIL+f'DailyTrainTimetable/OD/Inclusive/{first}/to/{last}/{day}')
    try:
        payload,retrieved=client.get(path,DAILY_TTL)
        if high_speed:payload=thsr_schedule(payload,day)
        report,edges=normalize_rail(payload,day,{code:id for id,code in reverse.items() if code},origin,destination,retrieved)
    except ProviderFailure as error:
        return error.status(),None
    except (KeyError,ValueError,TypeError,AttributeError):
        return {'status':'unavailable','reason':'schema','http':200},None
    provider='TDX THSR v2' if high_speed else 'TDX TRA v3'
    if high_speed:
        for edge in edges:edge['provider']=provider
        report['fields']=['TrainDate','DailyTrainInfo.TrainNo','StopTimes.StationID','StopTimes.StopSequence','StopTimes.ArrivalTime','StopTimes.DepartureTime']
    planned={'provider':provider,'source':'scheduled','serviceDate':day,'complete':True,'coverage':{'origin':origin,'destination':destination},
             'asOf':retrieved,'validUntil':retrieved+SCHEDULE_VALID_MS,'edges':edges,'places':[]}
    # Empty/partial contract data does not establish that no service exists.
    return report,planned if edges else None


def bus_route_sequences(payload):
    """Key stop sequences by route, subroute and direction. Stop names are never keys."""
    if not isinstance(payload,list):
        raise ValueError('invalid bus response')
    result={}
    for route in payload:
        key=(route['RouteUID'],route['SubRouteUID'],route['Direction'])
        if not all(isinstance(value,str) and value for value in key[:2]) or type(key[2]) is not int or key[2] not in (0,1):
            raise ValueError('unknown bus route direction')
        stops=sorted(route['Stops'],key=lambda row:row['StopSequence'])
        if key in result or not stops or len({stop['StopSequence'] for stop in stops})!=len(stops):
            raise ValueError('ambiguous bus stop sequence')
        if any(not stop.get('StopUID') or type(stop['StopSequence']) is not int for stop in stops):
            raise ValueError('invalid bus stop')
        result[key]=tuple(stop['StopUID'] for stop in stops)
    return result


def bus_vehicle_window(rows, route, boarding, alighting, now):
    """Accept at most one unambiguous, fresh vehicle pair for one confirmed stop sequence."""
    from collections import defaultdict
    matches=defaultdict(dict)
    ambiguous=set()
    key,stop_ids=route
    if boarding==alighting or boarding not in stop_ids or alighting not in stop_ids:
        return None
    if stop_ids.count(boarding)!=1 or stop_ids.count(alighting)!=1 or stop_ids.index(boarding)>=stop_ids.index(alighting):
        return None
    for row in rows:
        if (row.get('RouteUID'),row.get('SubRouteUID'),row.get('Direction'))!=key:
            continue
        identity=row.get('PlateNumb')
        stop=row.get('StopUID')
        seconds=row.get('EstimateTime')
        if (not isinstance(identity,str) or not identity.strip() or identity.strip() in ('-','-1','0') or
            stop not in (boarding,alighting) or type(seconds) is not int or not 0<=seconds<=3600 or row.get('StopStatus')!=0):
            continue
        try:
            stamp=datetime.fromisoformat(row['SrcUpdateTime'])
            if stamp.tzinfo is None:
                continue
            timestamp=int(stamp.timestamp()*1000)
        except (ValueError,TypeError,KeyError):
            continue
        if not 0<=now-timestamp<=90000 or row.get('StopSequence')!=stop_ids.index(stop)+1:
            continue
        if stop in matches[identity]:
            ambiguous.add(identity)
        matches[identity][stop]=(timestamp+seconds*1000,timestamp)
    windows=[]
    for vehicle,stops in matches.items():
        if vehicle in ambiguous or boarding not in stops or alighting not in stops:
            continue
        (begin,a),(end,b)=stops[boarding],stops[alighting]
        if now<begin<end and abs(a-b)<=30000:
            windows.append({'depart':begin,'arrive':end,'evidenceStatus':'ESTIMATED','validUntil':min(a,b)+90000})
    return windows[0] if len(windows)==1 else None


def boarding_arrivals(client, transfer, now=None):
    """Return stop-level estimates only. A boarding estimate is not a trip ETA."""
    import time
    from urllib.parse import urlencode
    clock = now or (lambda: int(time.time()*1000))
    routes = {(r['routeId'],r['subRouteId'],r['direction'],r['stops'][0]['id']):r
              for r in transfer['routes']}
    filters = [
        f"(RouteUID eq '{r}' and SubRouteUID eq '{s}' and Direction eq {d} and StopUID eq '{stop}')"
        for r,s,d,stop in routes
    ]
    try:
        rows,retrieved = client.get(BUS+'EstimatedTimeOfArrival/City/Taoyuan?'+urlencode({'$filter':' or '.join(filters)}),30)
    except ProviderFailure as error:
        return error.status()
    if not isinstance(rows,list):
        return {'status':'unavailable','reason':'schema','http':200}
    checked=clock()
    arrivals=[]
    for key,route in routes.items():
        candidates=[]
        for row in rows:
            if not isinstance(row,dict) or tuple(row.get(k) for k in ('RouteUID','SubRouteUID','Direction','StopUID'))!=key:
                continue
            if row.get('StopSequence')!=route['stops'][0]['sequence']:
                continue
            candidates.append(boarding_status(row,checked))
        result={'routeId':key[0],'subRouteId':key[1],'direction':key[2],'stopId':key[3],
                'status':'UNKNOWN','reason':'missing-stop-data'}
        predictions=[row for row in candidates if row['status']=='ESTIMATED']
        if predictions:
            result.update(min(predictions,key=lambda row:row['estimatedAt']))
        elif candidates:
            result.update(max(candidates,key=lambda row:row.get('sourceUpdated',0)))
        arrivals.append(result)
    return {'status':'ok','provider':'TDX Bus v2','retrievedAt':retrieved,'sampleCount':len(rows),'arrivals':arrivals}


def boarding_status(row, now):
    """Interpret a single N1 stop estimate without treating terminal flags as ETAs."""
    try:
        source=datetime.fromisoformat(row['SrcUpdateTime'])
        if source.tzinfo is None:
            raise ValueError('offset required')
        updated=int(source.timestamp()*1000)
    except (ValueError,TypeError,KeyError):
        return {'status':'UNKNOWN','reason':'missing-source-time'}
    evidence={'sourceUpdated':updated}
    if not 0<=now-updated<90000:
        return {**evidence,'status':'STALE','reason':'outside-freshness-window'}
    flags={1:'not-dispatched',2:'stop-skipped',3:'last-service-passed',4:'not-operating-today'}
    flag=row.get('StopStatus')
    if type(flag) is not int or not 0<=flag<=4:
        return {**evidence,'status':'UNKNOWN','reason':'unknown-provider-status'}
    if flag:
        if flag==1:
            try:
                next_bus=datetime.fromisoformat(row['NextBusTime'])
                if next_bus.tzinfo is not None and 0<=next_bus.timestamp()*1000-now<=86400000:
                    evidence['nextScheduledAt']=int(next_bus.timestamp()*1000)
                    evidence['validUntil']=updated+90000
            except (TypeError,ValueError,KeyError):
                pass
        return {**evidence,'status':'UNKNOWN','reason':flags[flag]}
    if str(row.get('PlateNumb','')).strip() in ('-','-1','0'):
        return {**evidence,'status':'UNKNOWN','reason':'no-active-vehicle'}
    seconds=row.get('EstimateTime')
    if type(seconds) is not int or not 0<=seconds<=3600:
        reason='missing-estimate-field' if 'EstimateTime' not in row else 'null-estimate' if seconds is None else 'invalid-estimate'
        return {**evidence,'status':'UNKNOWN','reason':reason}
    at=updated+seconds*1000
    if at < now and not (seconds==0 and now-updated<1000):
        return {**evidence,'status':'UNKNOWN','reason':'prediction-elapsed'}
    return {**evidence,'status':'ESTIMATED','reason':'due' if seconds==0 else 'approaching',
            'estimatedAt':at,'validUntil':min(updated+90000,at+1000)}
