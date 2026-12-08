"""Synthetic TDX scenarios for comparing the Python planning service with the Worker port.

Every payload here is fabricated for testing. Nothing is a real timetable or observation.
"""
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[3]/'planning/data'
TZ = timezone(timedelta(hours=8))
PROFILES = json.loads((DATA/'bus-travel-profiles.json').read_text(encoding='utf-8'))


def ms(text):
    return int(datetime.fromisoformat(text).timestamp()*1000)


def iso(stamp):
    return datetime.fromtimestamp(stamp/1000, TZ).isoformat()


def stop(station, clock, seq, flag=0):
    return {'StationID': station, 'StopSequence': seq, 'ArrivalTime': clock, 'DepartureTime': clock, 'SuspendedFlag': flag}


def tra(day):
    def train(no, rows, flag=0):
        return {'TrainInfo': {'TrainNo': no, 'SuspendedFlag': flag}, 'StopTimes': rows}
    return {'TrainDate': day, 'UpdateTime': day+'T00:10:00+08:00', 'TrainTimetables': [
        train('1123', [stop('1000', '11:02', 1), stop('1020', '11:10', 2), stop('1070', '11:28', 3), stop('1100', '11:46', 4)]),
        train('117', [stop('1000', '12:00', 1), stop('1020', '12:08', 2), stop('1080', '12:30', 3), stop('1100', '12:40', 4)]),
        train('2131', [stop('1000', '12:20', 1), stop('1070', '12:45', 2, 1), stop('1100', '13:05', 3)]),
        train('999', [stop('1000', '12:30', 1), stop('1100', '13:10', 2)], flag=1),
        train('555', [stop('1000', '23:40', 1), stop('1070', '23:58', 2), stop('1100', '00:15', 3)]),
        train('1201', [stop('1100', '12:10', 1), stop('1000', '12:50', 2)]),
        {'TrainInfo': {'TrainNo': '777'}, 'StopTimes': []},
        train('1203', [stop('1000', '25:00', 1), stop('1100', '13:00', 2)]),
        train('117', [stop('1000', '12:00', 1), stop('1100', '12:40', 2)]),
    ]}


def thsr(day):
    def row(no, times):
        return {'TrainDate': day, 'DailyTrainInfo': {'TrainNo': no},
                'StopTimes': [{'StationID': code, 'StopSequence': i, 'ArrivalTime': clock, 'DepartureTime': clock}
                              for i, (code, clock) in enumerate(times, 1)]}
    return [row('0817', [('0990', '11:50'), ('1000', '12:01'), ('1010', '12:09'), ('1020', '12:21')]),
            row('0821', [('1000', '12:31'), ('1020', '12:51')]),
            row('0130', [('1020', '12:40'), ('1000', '13:00')])]


def bus_schedule(day_name, entries):
    rows = []
    for route, sub, direction, stop_uid, clocks in entries:
        rows.append({'RouteUID': route, 'SubRouteUID': sub, 'Direction': direction, 'UpdateTime': '2026-12-01T06:00:00+08:00',
                     'Timetables': [{'TripID': f'{route}-{i}', 'ServiceDay': {day_name: 1, 'Sunday': 0},
                                     'StopTimes': [{'StopUID': stop_uid, 'StopSequence': 1, 'DepartureTime': clock}]}
                                    for i, clock in enumerate(clocks, 1)]})
    rows.append({'RouteUID': 'TAO3220', 'SubRouteUID': 'TAO3220', 'Direction': 1, 'Timetables': []})
    return rows


def eta(now, rows):
    stamp = iso(now-10000)
    return [{'SrcUpdateTime': stamp, 'StopStatus': 0, **row} for row in rows]


def live_board(now, station, train, clock, delay):
    stamp = iso(now-5000)
    return {'SrcUpdateTime': stamp, 'StationLiveBoards': [
        {'StationID': station, 'TrainNo': train, 'RunningStatus': 1, 'DelayTime': delay,
         'ScheduleDepartureTime': clock, 'UpdateTime': stamp},
        {'StationID': station, 'TrainNo': '2131', 'RunningStatus': 2, 'ScheduleDepartureTime': '12:20', 'UpdateTime': stamp}]}


def bikes(now, rent=3, ret=5):
    stamp = iso(now-20000)
    return [{'StationUID': 'TAO500304003', 'SrcUpdateTime': stamp, 'ServiceStatus': 1, 'AvailableRentBikes': rent},
            {'StationUID': 'TAO500304001', 'SrcUpdateTime': stamp, 'ServiceStatus': 1, 'AvailableReturnBikes': ret}]


def profile(route_id):
    return [{k: v for k, v in row.items() if k != 'retrievedAt'} for row in PROFILES if row['RouteID'] == route_id]


SUNNY = {'status': 'ok', 'temperature': 21.5, 'precipitation': 0, 'weatherCode': 1, 'temperatureUnit': '°C',
         'rainUnit': 'mm', 'observationTime': '2026-12-10T11:45', 'timezone': 'Asia/Taipei', 'source': 'Open-Meteo', 'retrievedAt': 1}


def scenarios():
    result = []
    # 1. Stale bundled travel profiles: the bus legs need S2STravelTime refreshes.
    now = ms('2026-12-10T11:50:00+08:00')
    day = '2026-12-10'
    taipei_feeds = [
        {'match': 'DailyTrainTimetable/OD/Inclusive/1000/to/1100/'+day, 'payload': tra(day), 'retrieved': now-1000},
        {'match': 'S2STravelTime/City/Taoyuan/3220', 'payload': profile('3220'), 'retrieved': now-900},
        {'match': 'S2STravelTime/City/Taoyuan/133', 'payload': profile('133'), 'retrieved': now-800},
        {'match': 'Bus/Schedule/City/Taoyuan', 'payload': bus_schedule('Thursday', [
            ('TAO3220', 'TAO3220', 0, 'TAO2548', ['12:30', '13:00', '13:40']),
            ('TAO133', 'TAO133', 0, 'TAO5642', ['12:45', '15:30'])]), 'retrieved': now-700},
        {'match': 'StationLiveBoard/Station/1000', 'payload': live_board(now, '1000', '117', '12:00', 5), 'retrieved': now-600},
        {'match': 'EstimatedTimeOfArrival', 'payload': eta(now, [
            {'RouteUID': 'TAO3220', 'SubRouteUID': 'TAO3220', 'Direction': 0, 'StopUID': 'TAO2548', 'StopSequence': 1, 'PlateNumb': 'FAKE-1', 'EstimateTime': 300},
            {'RouteUID': 'TAO3220', 'SubRouteUID': 'TAO3220', 'Direction': 0, 'StopUID': 'TAO270', 'StopSequence': 15, 'PlateNumb': 'FAKE-1', 'EstimateTime': 1500},
            {'RouteUID': 'TAO133', 'SubRouteUID': 'TAO133', 'Direction': 0, 'StopUID': 'TAO5642', 'StopSequence': 1, 'PlateNumb': '-1', 'EstimateTime': None},
        ]), 'retrieved': now-500},
        {'match': 'Bike/Availability', 'payload': bikes(now), 'retrieved': now-400},
    ]
    result.append({'name': 'taipei-ncu stale profiles with guardian and bike', 'now': now, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day}&guardian=1&bike=1', 'tdx': taipei_feeds})
    result.append({'name': 'taipei-ncu default query', 'now': now, 'weather': SUNNY,
                   'path': '/api/corridor-evidence?id=taipei-ncu', 'tdx': taipei_feeds})
    result.append({'name': 'yingge to zhongli rail only', 'now': now, 'weather': {'status': 'unavailable', 'http': 503},
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day}&origin=yingge&destination=zhongli',
                   'tdx': [{'match': 'OD/Inclusive/1070/to/1100', 'payload': tra(day), 'retrieved': now}]})
    result.append({'name': 'zhongli straight to campus by bus', 'now': now, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day}&origin=zhongli&guardian=1', 'tdx': taipei_feeds})
    result.append({'name': 'rail rate limited', 'now': now, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day}',
                   'tdx': [{'match': 'DailyTrainTimetable', 'failure': ['rate-limit', 429]}]})
    result.append({'name': 'bus schedule needs credentials', 'now': now, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day}',
                   'tdx': [taipei_feeds[0], {'match': 'S2STravelTime', 'failure': ['needs-credentials', None]}]})
    result.append({'name': 'rail schema broken', 'now': now, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day}',
                   'tdx': [{'match': 'DailyTrainTimetable', 'payload': {'TrainDate': '2026-12-11', 'TrainTimetables': []}, 'retrieved': now}]})
    result.append({'name': 'overview only', 'now': now, 'weather': SUNNY,
                   'path': '/api/corridor-evidence?id=taipei-ncu&overview=1', 'tdx': []})
    for name, query in [('outside window', 'id=taipei-ncu&date=2027-02-01'), ('past day', 'id=taipei-ncu&date=2026-12-09'),
                        ('invalid date', 'id=taipei-ncu&date=2026-13-01'), ('unknown corridor', 'id=nowhere'),
                        ('same station', 'id=taipei-ncu&origin=ncu&destination=ncu'), ('unknown station', 'id=taipei-ncu&origin=mars')]:
        result.append({'name': name, 'now': now, 'weather': SUNNY, 'path': '/api/corridor-evidence?'+query, 'tdx': []})

    # 2. Fresh bundled profiles on their capture day: no S2S refresh, bike route still fresh.
    now2 = ms('2026-12-03T10:00:00+08:00')
    day2 = '2026-12-03'
    rainy = {**SUNNY, 'precipitation': 0.4, 'weatherCode': 61}
    fresh_feeds = [
        {'match': 'OD/Inclusive/1000/to/1100/'+day2, 'payload': tra(day2), 'retrieved': now2},
        {'match': 'Bus/Schedule', 'payload': bus_schedule('Thursday', [
            ('TAO3220', 'TAO3220', 0, 'TAO2548', ['12:30', '22:50']), ('TAO133', 'TAO133', 0, 'TAO5642', ['11:15'])]), 'retrieved': now2},
        {'match': 'StationLiveBoard', 'payload': live_board(now2, '1000', '1123', '11:02', 12), 'retrieved': now2},
        {'match': 'EstimatedTimeOfArrival', 'payload': [], 'retrieved': now2},
        {'match': 'Bike/Availability', 'payload': bikes(now2, rent=0), 'retrieved': now2},
    ]
    result.append({'name': 'fresh profiles, no bikes to rent', 'now': now2, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day2}&guardian=1&bike=1', 'tdx': fresh_feeds})
    result.append({'name': 'fresh profiles, rain blocks bike', 'now': now2, 'weather': rainy,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day2}&bike=1', 'tdx': fresh_feeds})
    with_bikes = [*fresh_feeds[:4], {'match': 'Bike/Availability', 'payload': bikes(now2), 'retrieved': now2}]
    result.append({'name': 'fresh profiles with bike option', 'now': now2, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=taipei-ncu&date={day2}&bike=1', 'tdx': with_bikes})

    # 3. High-speed rail corridor.
    thsr_feeds = [
        {'match': 'THSR/DailyTimetable/TrainDate/'+day, 'payload': thsr(day), 'retrieved': now},
        {'match': 'S2STravelTime/City/Taoyuan/3221', 'payload': profile('3221'), 'retrieved': now},
        {'match': 'S2STravelTime/City/Taoyuan/1730', 'payload': profile('1730'), 'retrieved': now},
        {'match': 'Bus/Schedule', 'payload': bus_schedule('Thursday', [
            ('TAO1730', 'TAO1730', 1, 'TAO9677', ['12:35', '13:05']), ('TAO3221', 'TAO3221', 1, 'TAO9677', ['18:10'])]), 'retrieved': now},
        {'match': 'EstimatedTimeOfArrival', 'payload': eta(now, [
            {'RouteUID': 'TAO1730', 'SubRouteUID': 'TAO1730', 'Direction': 1, 'StopUID': 'TAO9677', 'StopSequence': 1, 'PlateNumb': 'FAKE-2', 'EstimateTime': 120},
            {'RouteUID': 'TAO3221', 'SubRouteUID': 'TAO3221', 'Direction': 1, 'StopUID': 'TAO9677', 'StopSequence': 1, 'StopStatus': 1,
             'NextBusTime': '2026-12-10T18:10:00+08:00'},
        ]), 'retrieved': now},
    ]
    result.append({'name': 'thsr corridor with guardian', 'now': now, 'weather': SUNNY,
                   'path': f'/api/corridor-evidence?id=thsr-ncu&date={day}&guardian=1', 'tdx': thsr_feeds})
    result.append({'name': 'boarding arrivals thsr', 'now': now, 'weather': SUNNY, 'path': '/api/boarding-arrivals?id=thsr-ncu', 'tdx': thsr_feeds})
    result.append({'name': 'boarding arrivals taipei', 'now': now, 'weather': SUNNY, 'path': '/api/boarding-arrivals?id=taipei-ncu', 'tdx': taipei_feeds})
    result.append({'name': 'boarding arrivals failure', 'now': now, 'weather': SUNNY, 'path': '/api/boarding-arrivals?id=taipei-ncu',
                   'tdx': [{'match': 'Estimated', 'failure': ['cooldown', 429]}]})
    result.append({'name': 'boarding arrivals unknown', 'now': now, 'weather': SUNNY, 'path': '/api/boarding-arrivals?id=x', 'tdx': []})
    result.append({'name': 'corridor list', 'now': now, 'weather': SUNNY, 'path': '/api/corridors', 'tdx': []})
    return result


if __name__ == '__main__':
    print(json.dumps(scenarios(), ensure_ascii=False))
