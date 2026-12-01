"""Bounded public-source queries. Provider secrets never leave the server boundary."""
import json
import math
import os
import threading
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from urllib.parse import urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError

_LOCK = threading.Lock()
_CACHE = {}
_LAST_WALK = 0.0
TDX = 'https://tdx.transportdata.tw'
WALK = 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/'
WEATHER = 'https://api.open-meteo.com/v1/forecast'


class DenyRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def get_json(url, headers=None, data=None):
    request = Request(url, data=data, headers={
        'User-Agent': 'NODE-Corridor-Dev/0.2',
        'Accept': 'application/json',
        **(headers or {}),
    })
    with build_opener(DenyRedirect()).open(request, timeout=7) as response:
        raw = response.read(8_000_001)
        if len(raw) > 8_000_000:
            raise ValueError('provider response exceeds local limit')
        return json.loads(raw)


def cached(key, ttl, load):
    with _LOCK:
        now = time.monotonic()
        if key not in _CACHE or _CACHE[key][0] <= now:
            if len(_CACHE) >= 128:
                _CACHE.pop(next(iter(_CACHE)))
            value = load()
            lifetime = min(ttl,45) if value.get('status')=='unavailable' else ttl
            _CACHE[key] = (time.monotonic() + lifetime, value)
        return _CACHE[key][1]


def _failure(error):
    return {'status': 'unavailable', 'http': error.code if isinstance(error, HTTPError) else None}


def walk(a, b):
    def load():
        global _LAST_WALK
        time.sleep(max(0, 1.1 - (time.monotonic() - _LAST_WALK)))
        _LAST_WALK = time.monotonic()
        try:
            coords = f"{a['lon']},{a['lat']};{b['lon']},{b['lat']}"
            payload = get_json(WALK + coords + '?overview=full&geometries=geojson')
            if payload['code'] != 'Ok':
                raise ValueError('no foot route')
            route = payload['routes'][0]
            geometry = route['geometry']
            if (geometry['type'] != 'LineString' or len(geometry['coordinates']) < 2 or
                    not (math.isfinite(route['duration']) and route['duration'] > 0 and
                         math.isfinite(route['distance']) and route['distance'] > 0)):
                raise ValueError('invalid foot route')
            return {'status':'ok','mode':'walk','from':a['id'],'to':b['id'],
                    'seconds':math.ceil(route['duration']),'meters':round(route['distance']),
                    'geometry':geometry,'source':'FOSSGIS / OpenStreetMap','retrievedAt':int(time.time()*1000)}
        except (HTTPError, URLError, TimeoutError, KeyError, IndexError, TypeError, ValueError) as error:
            return {**_failure(error),'from':a['id'],'to':b['id']}
    return cached(('foot',a['lat'],a['lon'],b['lat'],b['lon']),3600,load)


def weather(node):
    if os.getenv('NODE_DISABLE_PUBLIC_WEATHER') == '1':
        return {'status':'disabled'}
    def load():
        try:
            query = urlencode({'latitude':node['lat'],'longitude':node['lon'],
                               'current':'temperature_2m,precipitation,weather_code','timezone':'Asia/Taipei'})
            value = get_json(WEATHER + '?' + query)
            current, units = value['current'], value['current_units']
            temperature, precipitation = current['temperature_2m'],current['precipitation']
            if not math.isfinite(temperature) or not math.isfinite(precipitation) or precipitation < 0:
                raise ValueError('invalid weather')
            if value['timezone'] != 'Asia/Taipei':
                raise ValueError('unexpected weather timezone')
            observation = datetime.fromisoformat(current['time']).replace(tzinfo=ZoneInfo('Asia/Taipei'))
            age = (datetime.now(timezone.utc)-observation).total_seconds()
            if not -900 <= age <= 2700:
                return {'status':'stale','observationTime':current['time'],'source':'Open-Meteo'}
            return {'status':'ok','temperature':temperature,'precipitation':precipitation,
                    'weatherCode':current.get('weather_code'),'temperatureUnit':units['temperature_2m'],'rainUnit':units['precipitation'],
                    'observationTime':current['time'],'timezone':value['timezone'],
                    'source':'Open-Meteo','retrievedAt':int(time.time()*1000)}
        except (HTTPError, URLError, TimeoutError, KeyError, IndexError, TypeError, ValueError) as error:
            return _failure(error)
    return cached(('weather',node['lat'],node['lon']),600,load)


def tdx(corridor, day):
    """Probe authenticated feed shapes; do not promote unfused feeds to plan evidence."""
    client, secret = os.getenv('TDX_CLIENT_ID'), os.getenv('TDX_CLIENT_SECRET')
    if not client or not secret:
        return {'status':'needs-credentials','readyForPlanning':False,'feeds':{}}
    def load():
        try:
            body = urlencode({'grant_type':'client_credentials','client_id':client,
                              'client_secret':secret}).encode()
            token = get_json(TDX + '/auth/realms/TDXConnect/protocol/openid-connect/token',
                             {'Content-Type':'application/x-www-form-urlencoded'},body)['access_token']
            if not isinstance(token,str) or not token:
                raise ValueError('invalid token response')
        except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError) as error:
            return {**_failure(error),'readyForPlanning':False,'feeds':{}}
        feeds = {}
        rail = '/api/basic/v3/Rail/TRA/'
        bus = '/api/basic/v2/Bus/'
        city = '/City/' + corridor['tdxCity']
        endpoints = {
            'stations': (rail+'Station','Stations','StationID'),
            'railLines': (rail+'StationOfLine','StationOfLines','LineID'),
            'timetable': (rail+'DailyTrainTimetable/TrainDate/'+day,'TrainTimetables','StopTimes'),
            'railLive': (rail+'TrainLiveBoard','TrainLiveBoards','DelayTime'),
            'busRoutes': (bus+'Route'+city,None,'RouteUID'),
            'busStops': (bus+'Stop'+city,None,'StopUID'),
            'busStopSequence': (bus+'StopOfRoute'+city,None,'Stops'),
            'busArrival': (bus+'EstimatedTimeOfArrival'+city,None,'StopUID'),
        }
        for key,(path,wrapper,required) in endpoints.items():
            try:
                result = get_json(TDX + path + '?%24top=5&%24format=JSON',{'Authorization':'Bearer '+token})
                items = result[wrapper] if wrapper else result
                if not isinstance(items,list) or any(not isinstance(item,dict) or required not in item for item in items):
                    raise ValueError('provider shape mismatch')
                feeds[key] = {'status':'shape-verified' if items else 'empty','sampleCount':len(items)}
            except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError) as error:
                feeds[key] = _failure(error)
        return {'status':'contract-validation-required','readyForPlanning':False,'feeds':feeds}
    return cached(('tdx-contract',corridor['tdxCity'],day),600,load)
