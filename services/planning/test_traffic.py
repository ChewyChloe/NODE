import unittest
from datetime import datetime
from urllib.error import HTTPError, URLError

from tdx_client import TDXClient, ProviderFailure
from traffic import normalize_rail, bus_route_sequences


class TrafficTests(unittest.TestCase):
    def test_cache_token_refresh_and_local_budget(self):
        clock=[10]
        calls=[]
        def transport(url,headers,data):
            calls.append((url,headers,data))
            if '/token' in url:
                return {'access_token':'ephemeral-test-token','expires_in':60}
            return {'count':1}
        client=TDXClient(transport,clock=lambda:clock[0],credentials=lambda:('test-client','test-secret'))
        self.assertEqual(client.get('/api/basic/rail',10),client.get('/api/basic/rail',10))
        self.assertEqual(len(calls),2)
        clock[0]=31
        client.get('/api/basic/other',10)
        self.assertEqual(len(calls),3)
        clock[0]=71
        client.get('/api/basic/rail',10)
        self.assertEqual(len([call for call in calls if '/token' in call[0]]),2)
        self.assertNotIn('ephemeral-test-token',str(client.health()))
        client.per_minute=2
        with self.assertRaisesRegex(ProviderFailure,'local-budget'):
            client.get('/api/basic/further',10)

    def test_permission_and_quota_remain_distinct(self):
        for code,label in [(401,'invalid-credentials'),(403,'permission'),(404,'endpoint'),(429,'rate-limit')]:
            calls=[]
            def transport(url,headers,data):
                calls.append(url)
                raise HTTPError(url,code,'provider-message',{'Retry-After':'90'},None)
            client=TDXClient(transport,credentials=lambda:('test','test'))
            with self.assertRaisesRegex(ProviderFailure,label):
                client.get('/api/basic/rail',10)
            self.assertEqual(len(calls),1)
            if code==429:
                with self.assertRaisesRegex(ProviderFailure,'cooldown'):
                    client.get('/api/basic/bus',10)
                self.assertEqual(len(calls),1)

    def test_network_retry_is_bounded(self):
        calls=[]
        def transport(*args):
            calls.append(1)
            raise URLError('private provider string')
        client=TDXClient(transport,sleep=lambda _:None,credentials=lambda:('test','test'))
        with self.assertRaisesRegex(ProviderFailure,'network'):
            client.get('/api/basic/rail',10)
        self.assertEqual(len(calls),2)

    def test_rail_uses_only_stops_in_order_and_rolls_midnight(self):
        def stop(id,time,seq,flag=0):
            return {'StationID':id,'ArrivalTime':time,'DepartureTime':time,'StopSequence':seq,'SuspendedFlag':flag}
        day='2026-12-03'
        payload={'TrainDate':day,'TrainTimetables':[
            {'TrainInfo':{'TrainNo':'101','SuspendedFlag':0},'StopTimes':[stop('A','23:55',1),stop('C','23:59',2,1),stop('B','00:04',3)]},
            {'TrainInfo':{'TrainNo':'102','SuspendedFlag':1},'StopTimes':[stop('A','23:55',1),stop('B','00:04',2)]},
            {'TrainInfo':{'TrainNo':'103','SuspendedFlag':0},'StopTimes':[stop('B','11:10',1),stop('A','11:16',2)]}
        ]}
        report,edges=normalize_rail(payload,day,{'A':'taipei','B':'zhongli','C':'yingge'},'taipei','zhongli',1)
        self.assertEqual(report['acceptedTrains'],1)
        self.assertEqual(len(edges),1)
        self.assertEqual(edges[0]['evidenceStatus'],'SCHEDULED')
        self.assertEqual(edges[0]['arrive'],int(datetime.fromisoformat('2026-12-04T00:04:00+08:00').timestamp()*1000))

    def test_bus_directions_and_stop_ids_remain_separate(self):
        first={'RouteUID':'TAO1','SubRouteUID':'TAO11','Direction':0,
               'Stops':[{'StopUID':'s2','StopSequence':2},{'StopUID':'s1','StopSequence':1}]}
        back={**first,'Direction':1,'Stops':[{'StopUID':'s3','StopSequence':1}]}
        self.assertEqual(bus_route_sequences([first,back]),{('TAO1','TAO11',0):('s1','s2'),('TAO1','TAO11',1):('s3',)})
        with self.assertRaises(ValueError):
            bus_route_sequences([first,first])

    def test_bus_prediction_requires_the_same_vehicle_and_fresh_time(self):
        from traffic import bus_vehicle_window
        stamp='2026-12-02T10:00:00+08:00'
        now=int(datetime.fromisoformat(stamp).timestamp()*1000)
        corridor=(('TAO1','TAO11',0),('s1','s2'))
        base={'RouteUID':'TAO1','SubRouteUID':'TAO11','Direction':0,'PlateNumb':'test-vehicle',
              'SrcUpdateTime':stamp,'StopStatus':0}
        first={**base,'StopUID':'s1','StopSequence':1,'EstimateTime':60}
        second={**base,'StopUID':'s2','StopSequence':2,'EstimateTime':420}
        self.assertEqual(bus_vehicle_window([first,second],corridor,'s1','s2',now)['evidenceStatus'],'ESTIMATED')
        self.assertIsNone(bus_vehicle_window([first,{**second,'PlateNumb':'other'}],corridor,'s1','s2',now))
        self.assertIsNone(bus_vehicle_window([first,second],corridor,'s1','s2',now+120000))
        self.assertIsNone(bus_vehicle_window([first,{**second,'Direction':1}],corridor,'s1','s2',now))

    def test_guardian_adds_fresh_same_vehicle_edge_without_upgrading_scheduled_graph(self):
        from bus_planning import add_observed_bus_connections
        stamp = '2026-12-02T10:00:00+08:00'
        now = int(datetime.fromisoformat(stamp).timestamp() * 1000)
        common = {'RouteUID': 'R', 'SubRouteUID': 'S', 'Direction': 0, 'PlateNumb': 'test-vehicle',
                  'SrcUpdateTime': stamp, 'StopStatus': 0}
        first = {**common, 'StopUID': 'board', 'StopSequence': 1, 'EstimateTime': 60}
        last = {**common, 'StopUID': 'alight', 'StopSequence': 2, 'EstimateTime': 300}

        class Client:
            rows = [first, last]

            def get(self, path, ttl):
                assert 'EstimatedTimeOfArrival' in path and 'board' in path and 'alight' in path
                return self.rows, now

        transfer = {'campusStop': 'alight', 'routes': [
            {'routeId': 'R', 'subRouteId': 'S', 'direction': 0, 'name': '測試路線',
             'stops': [{'id': 'board', 'name': '上車'}, {'id': 'alight', 'name': '下車'}]}]}
        base = {'source': 'scheduled', 'validUntil': now+600000, 'edges': [
            {'mode': 'walk', 'to': 'bus:board'}]}
        graph, receipt = add_observed_bus_connections(Client(), base, transfer, now)
        self.assertEqual(receipt['matchedConnections'], 1)
        self.assertEqual(graph['source'], 'scheduled')
        self.assertEqual(graph['validUntil'], now+90000)
        self.assertEqual(graph['edges'][-1]['arrive'], now+300000)
        self.assertNotIn('test-vehicle', str(graph))
        mismatched = Client()
        mismatched.rows = [first, {**last, 'PlateNumb': 'other'}]
        self.assertIs(add_observed_bus_connections(mismatched, base, transfer, now)[0], base)
        self.assertEqual(add_observed_bus_connections(Client(), {**base, 'edges': []}, transfer, now)[1]['status'],
                         'missing-transfer-walk')

    def test_thsr_schedule_uses_its_own_station_ids_and_provider(self):
        from traffic import rail_evidence
        day='2026-12-03'
        corridor={'nodes':[
            {'id':'thsr-taipei','kind':'rail','thsrId':'1000'},
            {'id':'thsr-taoyuan','kind':'rail','thsrId':'1020'},
            {'id':'ncu','kind':'bus'}
        ]}
        class Client:
            def get(self,path,ttl):
                if 'THSR/DailyTimetable' not in path:
                    raise AssertionError('expected THSR endpoint')
                stops=[{'StationID':code,'ArrivalTime':clock,'DepartureTime':clock,'StopSequence':index}
                       for index,(code,clock) in enumerate([('1000','10:11'),('1020','10:32')],1)]
                return [{'TrainDate':day,'DailyTrainInfo':{'TrainNo':'0817'},'StopTimes':stops}],1
        report,evidence=rail_evidence(Client(),corridor,day,'thsr-taipei','thsr-taoyuan')
        self.assertEqual(report['acceptedTrains'],1)
        self.assertEqual(evidence['edges'][0]['provider'],'TDX THSR v2')
        self.assertEqual(evidence['coverage']['destination'],'thsr-taoyuan')
        self.assertIsNone(rail_evidence(Client(),corridor,day,'thsr-taipei','ncu')[1])

    def test_boarding_estimates_filter_direction_stop_age_and_omit_vehicle(self):
        from traffic import boarding_arrivals
        stamp='2026-12-02T10:00:00+08:00'
        at=int(datetime.fromisoformat(stamp).timestamp()*1000)
        transfer={'routes':[{'routeId':'TAO3221','subRouteId':'TAO3221','direction':1,
                            'stops':[{'id':'TAO9677','sequence':1}]}]}
        sample={'RouteUID':'TAO3221','SubRouteUID':'TAO3221','Direction':1,'StopUID':'TAO9677',
                'StopSequence':1,'EstimateTime':120,'StopStatus':0,'SrcUpdateTime':stamp,'PlateNumb':'fixture-only'}
        class Client:
            def get(self,path,ttl):
                return [sample,{**sample,'Direction':0,'EstimateTime':0}],at
        row=boarding_arrivals(Client(),transfer,lambda:at)['arrivals'][0]
        self.assertEqual(row['estimatedAt'],at+120000)
        self.assertEqual(row['status'],'ESTIMATED')
        self.assertNotIn('fixture-only',str(row))
        self.assertEqual(boarding_arrivals(Client(),transfer,lambda:at+90000)['arrivals'][0]['status'],'STALE')


class MultiModalTests(unittest.TestCase):
    def test_n1_zero_null_missing_and_terminal_flags_are_distinct(self):
        from traffic import boarding_status
        stamp='2026-12-02T10:00:00+08:00'
        now=int(datetime.fromisoformat(stamp).timestamp()*1000)
        record={'SrcUpdateTime':stamp,'StopStatus':0}
        expectations=[({},'missing-estimate-field'),({'EstimateTime':None},'null-estimate'),
                      ({'EstimateTime':0},'due'),({'StopStatus':1},'not-dispatched'),
                      ({'StopStatus':2},'stop-skipped'),({'StopStatus':3},'last-service-passed'),
                      ({'StopStatus':4},'not-operating-today')]
        for change,reason in expectations:
            self.assertEqual(boarding_status({**record,**change},now)['reason'],reason)
        self.assertEqual(boarding_status({**record,'EstimateTime':0},now+1000)['reason'],'prediction-elapsed')
        self.assertEqual(boarding_status(record,now+90000)['status'],'STALE')
        self.assertEqual(boarding_status({**record,'PlateNumb':'-1','EstimateTime':0},now)['reason'],'no-active-vehicle')
        later=boarding_status({**record,'StopStatus':1,'NextBusTime':'2026-12-02T10:05:00+08:00'},now)
        self.assertEqual(later['nextScheduledAt'],now+300000)
        self.assertNotIn('estimatedAt',later)

    def test_bus_model_needs_exact_stop_sequence_profile_and_walk(self):
        from bus_planning import build_bus_edges
        now=int(datetime.fromisoformat('2026-12-02T10:00:00+08:00').timestamp()*1000)
        ids={'RouteUID':'r','SubRouteUID':'sr','Direction':0}
        stops=[{'id':uid,'sequence':i,'providerStopId':pid,'name':uid}
               for i,(uid,pid) in enumerate([('UID1','id1'),('UID2','id2'),('UID3','id3')],1)]
        transfer={'campusStop':'UID3','routes':[{'routeId':'r','subRouteId':'sr','direction':0,'stops':stops,'name':'132'}],
                  'transfers':[{'boardingStop':'UID1','walk':{'status':'ok','to':'UID1','from':'zhongli',
                                                               'seconds':200,'meters':300,'retrievedAt':now}}]}
        schedule=[{**ids,'Timetables':[{'TripID':'t','ServiceDay':{'Thursday':1},
            'StopTimes':[{'StopUID':'UID1','DepartureTime':'10:30','StopSequence':1}]}]}]
        times=[{'FromStopID':'id1','ToStopID':'id2','RunTime':110},{'FromStopID':'id2','ToStopID':'id3','RunTime':220}]
        profile=[{**ids,'retrievedAt':now,'TravelTimes':[{'Weekday':99,'StartHour':10,'EndHour':10,'S2STimes':times}]}]
        args=(transfer,schedule,profile,'2026-12-03',now,now)
        edges,_=build_bus_edges(*args)
        self.assertEqual([edge['mode'] for edge in edges],['walk','bus'])
        self.assertEqual(edges[1]['arrive']-edges[1]['depart'],330000)
        self.assertEqual(edges[1]['evidenceStatus'],'ESTIMATED')
        times[1]['FromStopID']='UID2'
        self.assertEqual(build_bus_edges(*args)[0],[])


class GuardianEvidenceTests(unittest.TestCase):
    def test_station_delay_and_conservative_train_matching(self):
        from guardian_evidence import rail_station_observations, overlay_rail_station, source_epoch
        stamp='2026-12-03T10:00:00+08:00'
        now=source_epoch(stamp)
        board={'SrcUpdateTime':stamp,'StationLiveBoards':[{'StationID':'1000','TrainNo':'117','RunningStatus':1,
            'DelayTime':10,'ScheduleDepartureTime':'10:05','UpdateTime':stamp}]}
        rows=rail_station_observations(board,'1000','2026-12-03',now)
        self.assertEqual(len(rows),1)
        self.assertEqual(rail_station_observations(board,'1000','2026-12-03',now+90000),[])
        edge={'id':'train1','mode':'rail','from':'taipei','to':'zhongli','provider':'TDX TRA v3','providerId':'117',
              'serviceDate':'2026-12-03','depart':now+300000,'arrive':now+1800000}
        graph={'serviceDate':'2026-12-03','edges':[edge,{**edge,'from':'yingge'}],'source':'scheduled','validUntil':now+600000}
        updated=overlay_rail_station(graph,rows,'taipei')
        self.assertEqual(updated['source'],'scheduled')
        self.assertEqual(len(updated['edges']),1)
        self.assertEqual(updated['edges'][0]['depart'],edge['depart']+600000)
        self.assertEqual(overlay_rail_station(graph,rows+rows,'taipei'),graph)

    def test_you_bike_must_have_bikes_and_return_spaces(self):
        from bike_evidence import bike_edges
        from guardian_evidence import source_epoch
        stamp='2026-12-03T10:00:00+08:00'
        now=source_epoch(stamp)
        from pathlib import Path
        import json
        route=json.loads((Path(__file__).parent/'data/bike-transfers.json').read_text())['taipei-ncu']
        route={**route,'retrievedAt':now,'first':{**route['first'],'retrievedAt':now},'last':{**route['last'],'retrievedAt':now}}
        available=[{'StationUID':route['pickup']['id'],'SrcUpdateTime':stamp,'ServiceStatus':1,'AvailableRentBikes':1},
                   {'StationUID':route['dropoff']['id'],'SrcUpdateTime':stamp,'ServiceStatus':1,'AvailableReturnBikes':1}]
        edges,status,_=bike_edges(route,available,now)
        self.assertEqual([leg['mode'] for leg in edges],['walk','bike','walk'])
        self.assertEqual(status,'conditional')
        available[1]['AvailableReturnBikes']=0
        self.assertEqual(bike_edges(route,available,now)[1],'no-return-spaces')
        available[0]['AvailableRentBikes']=0
        self.assertEqual(bike_edges(route,available,now)[1],'no-bikes')
        self.assertEqual(bike_edges(route,available,now+180000)[1],'stale')

    def test_recorder_uses_capture_local_aliases_and_excludes_raw_secrets(self):
        from evidence_recorder import bus_receipt
        from guardian_evidence import source_epoch
        stamp='2026-12-03T10:00:00+08:00'
        now=source_epoch(stamp)
        row={'RouteUID':'TAO1','SubRouteUID':'TAO2','Direction':0,'StopUID':'TAO3','StopSequence':1,
             'SrcUpdateTime':stamp,'PlateNumb':'FAKE-PRIVATE','StopStatus':0,'EstimateTime':60,
             'access_token':'PRIVATE_AUTH_TEST'}
        result=bus_receipt([row,{**row,'StopUID':'TAO4','StopSequence':2}],{('TAO1','TAO2',0)},now)
        self.assertEqual(result['kind'],'ARCHIVE')
        self.assertEqual(result['samples'][0]['vehicleRef'],result['samples'][1]['vehicleRef'])
        self.assertNotIn('FAKE-PRIVATE',repr(result))
        self.assertNotIn('PRIVATE_AUTH_TEST',repr(result))
        self.assertNotEqual(result['samples'][0]['vehicleRef'],
                            bus_receipt([row],{('TAO1','TAO2',0)},now)['samples'][0]['vehicleRef'])


class FareTests(unittest.TestCase):
    """Same case as services/edge/traffic/test/fares.test.mjs."""
    def test_fares_attach_to_legs_and_failures_stay_unknown(self):
        import json
        from pathlib import Path
        from fares import apply_fares, bus_fare, thsr_fare
        def fares(rows):
            return [{'TicketType':t,'FareClass':c,'Price':p,'CabinClass':cab} for t,c,p,cab in rows]
        here=Path(__file__).parent/'data'
        corridor={**json.loads((here/'corridors.json').read_text(encoding='utf-8'))['taipei-ncu'],'railTransfer':'zhongli'}
        transfer=json.loads((here/'taoyuan-transfer.json').read_text(encoding='utf-8'))
        edge=lambda a,b:{'mode':'rail','provider':'TDX TRA v3','from':a,'to':b}
        plan={'coverage':{'origin':'taipei','destination':'ncu'},'edges':[edge('taipei','yingge'),edge('yingge','zhongli'),
              edge('taipei','zhongli'),edge('banqiao','shulin'),{'mode':'bus','providerId':'133'},{'mode':'walk','meters':300}]}
        asked=[]
        class Client:
            def get(self,path,ttl):
                asked.append(path)
                if '/1070/to/1100' in path:
                    raise ProviderFailure('provider')
                if 'RouteFare' in path:
                    return [{'RouteID':'133','IsFreeBus':0,'SectionFares':[{'Fares':fares([(1,1,18,None)])}]}],5
                a,b=path.split('ODFare/')[1].split('?')[0].split('/to/')
                return {'ODFares':[{'OriginStation':{'StationID':a},'DestinationStation':{'StationID':b},'Fares':fares([(1,1,50,None)])}]},5
        priced,report=apply_fares(Client(),plan,corridor,transfer)
        self.assertEqual(len(asked),4)
        self.assertEqual([row.get('fare','absent') for row in priced['edges']],[50,None,50,None,18,'absent'])
        self.assertEqual(report['status'],'partial')
        self.assertIsNone(thsr_fare([{'OriginStationID':'1','DestinationStationID':'2','Fares':fares([(1,1,160,1)])},
                                     {'OriginStationID':'1','DestinationStationID':'2','Fares':fares([(1,1,170,1)])}],'1','2'))
        self.assertEqual(bus_fare([{'RouteID':'133','IsFreeBus':1}],'133')['price'],0)
