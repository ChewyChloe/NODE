"""YouBike availability is a current observation, never a future reservation."""
from urllib.parse import urlencode

from guardian_evidence import source_epoch
from tdx_client import ProviderFailure

MAX_AGE=180000
ROUTE_MAX_AGE = 90*86400000


def bike_edges(route, rows, now):
    pickup,dropoff=route['pickup'],route['dropoff']
    docks=[]
    for dock,key in ((pickup,'AvailableRentBikes'),(dropoff,'AvailableReturnBikes')):
        matches=[row for row in rows if row.get('StationUID')==dock['id']]
        if len(matches)!=1:
            return [],'missing-dock',None
        entry=matches[0]
        updated=source_epoch(entry['SrcUpdateTime'])
        if not 0<=now-updated<MAX_AGE:
            return [],'stale',None
        if entry.get('ServiceStatus')!=1 or type(entry.get(key)) is not int or entry[key]<=0:
            return [],'no-bikes' if dock==pickup else 'no-return-spaces',None
        docks.append(updated+MAX_AGE)
    first,last=route['first'],route['last']
    if any(not 0<=now-x['retrievedAt']<ROUTE_MAX_AGE for x in (route,first,last)):
        return [],'route-stale',None
    end=min(docks)
    return [{**first,'toLabel':pickup['name']},
        {'mode':'bike','from':pickup['id'],'to':dropoff['id'],'fromLabel':pickup['name'],'toLabel':dropoff['name'],
         'seconds':route['seconds'],'meters':route['meters'],'provider':'TDX Bike + '+route['source'],
         'evidenceStatus':'ESTIMATED','validUntil':end,'conditional':True},
        {**last,'fromLabel':dropoff['name']}],'conditional',end


def bike_connection(client,graph,route,weather,now):
    if weather.get('status')!='ok' or weather.get('precipitation')!=0 or weather.get('weatherCode') not in (0,1,2,3):
        return graph,{'status':'weather-unknown-or-unsuitable'}
    pairs=[route['pickup']['id'],route['dropoff']['id']]
    query=urlencode({'$filter':' or '.join(f"StationUID eq '{item}'" for item in pairs)})
    try:
        rows,retrieved=client.get('/api/basic/v2/Bike/Availability/City/Taoyuan?'+query,45)
        edges,status,expiry=bike_edges(route,rows,max(now,retrieved))
    except ProviderFailure as error:
        return graph,error.status()
    except (KeyError,ValueError,TypeError,AttributeError):
        return graph,{'status':'unavailable','reason':'schema'}
    if not edges:
        return graph,{'status':status}
    return {**graph,'edges':graph['edges']+edges}, {'status':status,'validUntil':expiry,'retrievedAt':retrieved}
