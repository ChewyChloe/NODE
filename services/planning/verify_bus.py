"""One manually triggered corridor probe. Emits only counts, public route IDs and timestamps."""
import argparse
from datetime import datetime
import json
from pathlib import Path

from evidence_recorder import bus_receipt
from urllib.parse import urlencode

from providers import TDX_CLIENT
from server import BUS_TRANSFER, THSR_TRANSFER
from tdx_client import ProviderFailure
from traffic import BUS, ZONE, boarding_status, bus_vehicle_window

FEEDS = {'WINDOWS':'Schedule','N1':'EstimatedTimeOfArrival','A1':'RealTimeByFrequency','A2':'RealTimeNearStop'}


def probe(client, transfer, feed, recording=None):
    routes = transfer['routes']
    keys = {(r['routeId'],r['subRouteId'],r['direction']):r for r in routes}
    filters = [f"(RouteUID eq '{r}' and SubRouteUID eq '{s}' and Direction eq {d})" for r,s,d in keys]
    path = BUS+FEEDS[feed]+'/City/Taoyuan?'+urlencode({'$filter':' or '.join(filters)})
    report = {'feed':feed,'checkedAt':datetime.now(ZONE).isoformat(),'routes':{}}
    try:
        rows, retrieved = client.get(path,30)
    except ProviderFailure as error:
        return {**report,**error.status()}
    if not isinstance(rows,list):
        return {**report,'status':'invalid-schema','http':200}
    now = int(datetime.now(ZONE).timestamp()*1000)
    if recording is not None and feed=='N1':
        with recording.open('x',encoding='utf-8') as output:
            json.dump(bus_receipt(rows,keys,retrieved),output,ensure_ascii=False,indent=2)
    report.update(status='sampled',http=200,retrievedAt=retrieved,count=len(rows))
    for key,route in keys.items():
        subset=[row for row in rows if tuple(row.get(k) for k in ('RouteUID','SubRouteUID','Direction'))==key]
        item={'rows':len(subset),'presentFields':sorted({field for row in subset for field in row})}
        if feed=='WINDOWS':
            start=route['stops'][0]
            weekdays=('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')
            windows={}
            for name in weekdays:
                departures=sorted({stop['DepartureTime'] for row in subset for trip in row.get('Timetables',[])
                    if trip.get('ServiceDay',{}).get(name)==1 for stop in trip.get('StopTimes',[])
                    if stop.get('StopUID')==start['id'] and stop.get('StopSequence')==start['sequence'] and stop.get('DepartureTime')})
                windows[name]={'first':departures[0],'last':departures[-1],'departures':len(departures)} if departures else None
            item['windows']=windows
        if feed=='N1':
            stops=tuple(stop['id'] for stop in route['stops'])
            board=stops[0]
            campus=route.get('campusStop',transfer.get('campusStop'))
            status=[boarding_status(row,now) for row in subset if row.get('StopUID')==board and row.get('StopSequence')==route['stops'][0]['sequence']]
            item.update(boardingReasons=sorted({s['reason'] for s in status}),
                        validBoardingETAs=sum(s['status']=='ESTIMATED' for s in status),
                        unambiguousVehiclePair=bus_vehicle_window(subset,(key,stops),board,campus,now) is not None)
        report['routes'][route['name']]=item
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('corridor',choices=['tra','thsr'])
    parser.add_argument('feed',choices=FEEDS)
    parser.add_argument('--record',type=Path,help='Requires verified retention permission; creates a new normalized N1 receipt')
    parser.add_argument('--retention-reviewed',action='store_true')
    args=parser.parse_args()
    if args.record and (args.feed!='N1' or not args.retention_reviewed):
        parser.error('recording requires N1 and --retention-reviewed')

    print(json.dumps(probe(TDX_CLIENT,BUS_TRANSFER if args.corridor=='tra' else THSR_TRANSFER,args.feed,args.record),ensure_ascii=False))
