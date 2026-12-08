"""Scoped live observations. A partially observed itinerary remains SCHEDULED."""
from datetime import datetime

from traffic import RAIL, ZONE, _seconds
from tdx_client import ProviderFailure

MAX_AGE = 90000


def source_epoch(value):
    timestamp=datetime.fromisoformat(value)
    if timestamp.tzinfo is None:
        raise ValueError('source timezone missing')
    return int(timestamp.timestamp()*1000)


def rail_station_observations(payload, station, service_day, now):
    observations=[]
    source=source_epoch(payload['SrcUpdateTime'])
    if not 0<=now-source<MAX_AGE or datetime.fromtimestamp(source/1000,ZONE).date().isoformat()!=service_day:
        return observations
    for row in payload['StationLiveBoards']:
        try:
            updated=source_epoch(row['UpdateTime'])
            status=row['RunningStatus']
            delay=row.get('DelayTime')
            departure=_seconds(row['ScheduleDepartureTime'])
            if (row['StationID']!=station or not 0<=now-updated<MAX_AGE or
                status not in (0,1,2) or status==1 and (type(delay) is not int or not 0<delay<=180)):
                continue
            observed=min(updated,source)
            observations.append({'stationId':station,'trainNo':str(row['TrainNo']),'status':status,
                'delayMinutes':delay if status==1 else 0,'serviceDate':service_day,'departureClockSeconds':departure,
                'sourceUpdated':observed,'validUntil':observed+MAX_AGE,'provider':'TDX TRA StationLiveBoard'})
        except (TypeError,ValueError,KeyError,OverflowError):
            continue
    return observations


def overlay_rail_station(graph, observations, origin):
    selects={}
    for row in observations:
        selects.setdefault((row['trainNo'],row['departureClockSeconds']),[]).append(row)
    edges=[]
    changed={}
    for edge in graph['edges']:
        if (edge['mode']=='rail' and edge['from']==origin and edge.get('provider')=='TDX TRA v3' and
            edge.get('serviceDate')==graph['serviceDate']):
            depart=datetime.fromtimestamp(edge['depart']/1000,ZONE)
            depart_seconds=depart.hour*3600+depart.minute*60+depart.second
            candidates=selects.get((edge['providerId'],depart_seconds),[])
            if len(candidates)==1 and candidates[0]['status'] in (1,2) and depart.date().isoformat()==graph['serviceDate']:
                row=candidates[0]
                changed[edge['id']]=row
                if row['status']==2:
                    edge={**edge,'status':'cancelled'}
                else:
                    offset=row['delayMinutes']*60000
                    edge={**edge,'status':'delayed','depart':edge['depart']+offset,'arrive':edge['arrive']+offset,
                          'evidenceStatus':'ESTIMATED','validUntil':row['validUntil']}
        edges.append(edge)
    # Edges for the same train boarding further down are not eligible as reliable alternatives.
    edges=[edge for edge in edges if not (edge.get('id') in changed and edge['mode']=='rail' and edge['from']!=origin)]
    if changed:
        return {**graph,'edges':edges,'guardianEvents':list(changed.values()),
                'validUntil':min(graph['validUntil'],*(row['validUntil'] for row in changed.values()))}
    return graph


def apply_rail_live(client, graph, station_id, origin, now):
    try:
        payload,retrieved=client.get(RAIL+'StationLiveBoard/Station/'+station_id,45)
        observed=rail_station_observations(payload,station_id,graph['serviceDate'],max(now,retrieved))
    except ProviderFailure as error:
        return graph,error.status()
    except (KeyError,TypeError,ValueError,AttributeError):
        return graph,{'status':'unavailable','reason':'schema'}
    result=overlay_rail_station(graph,observed,origin)
    return result,{'status':'sampled','http':200,'retrievedAt':retrieved,'rows':len(payload['StationLiveBoards']),
                   'freshObservations':len(observed),'applied':len(result.get('guardianEvents',[]))}
