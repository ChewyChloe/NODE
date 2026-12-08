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

from tdx_client import ProviderFailure, TDXClient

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


TDX_CLIENT=TDXClient(get_json,budget=int(os.getenv('NODE_TDX_HOURLY_BUDGET','24')),
                     per_minute=int(os.getenv('NODE_TDX_MINUTE_BUDGET','4')))

FEEDS={
    'stations':('/api/basic/v3/Rail/TRA/Station','Stations','StationID',86400),
    'railLines':('/api/basic/v3/Rail/TRA/StationOfLine','StationOfLines','LineID',86400),
    'railLive':('/api/basic/v3/Rail/TRA/TrainLiveBoard','TrainLiveBoards','DelayTime',60),
    'busRoutes':('/api/basic/v2/Bus/Route/City/Taoyuan',None,'RouteUID',86400),
    'busStops':('/api/basic/v2/Bus/Stop/City/Taoyuan',None,'StopUID',86400),
    'busStopSequence':('/api/basic/v2/Bus/StopOfRoute/City/Taoyuan',None,'Stops',86400),
    'busArrival':('/api/basic/v2/Bus/EstimatedTimeOfArrival/City/Taoyuan',None,'StopUID',60),
}

def tdx_sample(name):
    path,wrapper,required,ttl=FEEDS[name]
    try:
        payload,retrieved=TDX_CLIENT.get(path+'?%24top=5&%24format=JSON',ttl)
        items=payload[wrapper] if wrapper else payload
        if not isinstance(items,list) or any(not isinstance(row,dict) or required not in row for row in items):
            raise ValueError('shape mismatch')
        return {'status':'shape-verified' if items else 'empty','http':200,'sampleCount':len(items),
                'requiredField':required,'retrievedAt':retrieved,
                'sourceUpdated':payload.get('SrcUpdateTime') if wrapper else None}
    except ProviderFailure as error:
        return error.status()
    except (KeyError,TypeError,ValueError):
        return {'status':'unavailable','reason':'schema','http':200}
