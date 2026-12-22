"""Serve the existing Web App and read-only corridor evidence from one local origin."""
import argparse
from datetime import date, datetime, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import subprocess
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote
from zoneinfo import ZoneInfo

from companion_provider import classify, configured as companion_configured
from account import ACCOUNT, session_cookie
from bike_evidence import bike_connection
from bus_planning import WALK_MAX_AGE, add_observed_bus_connections, scheduled_connection
from providers import TDX_CLIENT, walk, weather
from guardian_evidence import apply_rail_live
from fares import apply_fares
from traffic import boarding_arrivals, rail_evidence
from local_ocr import MAX_BYTES, recognize
from google_maps import MAPS

ROOT = Path(__file__).resolve().parents[2]
RELEASE_FILE = ROOT/'preview-release.json'
RELEASE = json.loads(RELEASE_FILE.read_text()) if RELEASE_FILE.is_file() else None
BUS_TRANSFER = json.loads((Path(__file__).parent/'data/taoyuan-transfer.json').read_text(encoding='utf-8'))
THSR_TRANSFER = json.loads((Path(__file__).parent/'data/thsr-transfer.json').read_text(encoding='utf-8'))
LOCAL_PLACES = json.loads((ROOT/'apps/web/assets/data/local-places.json').read_text(encoding='utf-8'))
CORRIDORS = json.loads((Path(__file__).parent/'data/corridors.json').read_text(encoding='utf-8'))

BIKE_ROUTES = json.loads((Path(__file__).parent/'data/bike-transfers.json').read_text(encoding='utf-8'))
BUS_PROFILES = json.loads((Path(__file__).parent/'data/bus-travel-profiles.json').read_text(encoding='utf-8'))


def current_transfer_walks(transfer, station, now):
    places={node['id']:node for node in transfer.get('stopPositions',[])}
    paths=[]
    for item in transfer['transfers']:
        current=item.get('walk',{})
        stop=places.get(item['boardingStop'])
        if stop and (current.get('from')!=station['id'] or
                     not 0<=now-current.get('retrievedAt',0)<WALK_MAX_AGE):
            current=walk(station,stop)
        paths.append({**item,'walk':current})
    return {**transfer,'transfers':paths}


HOURS_MAX_AGE_DAYS = 30  # routine hours are re-read from the official pages at least monthly


def scheduled_visits(evidence, day, venues, nodes, walks):
    """Published weekly hours give a conditional window. Exceptions remain unverified."""
    if not evidence:
        return
    local_day=date.fromisoformat(day)
    for venue in venues:
        hours=venue.get('planningHours')
        if not hours or local_day.weekday() in hours.get('closedWeekdays',[]) or (
                hours.get('closedFirstMonday') and local_day.weekday()==0 and local_day.day<=7):
            continue
        if not 0<=(local_day-date.fromisoformat(hours['checked'])).days<=HOURS_MAX_AGE_DAYS:
            continue
        place,station=venue['id'],venue['station']
        legs=[row for row in walks if row['status']=='ok' and
              (row['from'],row['to']) in ((station,place),(place,station))]
        if {(row['from'],row['to']) for row in legs}!={(station,place),(place,station)}:
            continue
        def at(clock):
            return int(datetime.fromisoformat(day+'T'+clock+':00+08:00').timestamp()*1000)
        evidence['places'].append({'id':place,'station':station,'title':nodes[place]['name'],
            'open':at(hours['opens']),'close':at(hours['weekendClose'] if local_day.weekday()>=5 else hours['weekdayClose']),
            'openState':'scheduled','minimumSeconds':1800,'desiredSeconds':1800,'outdoor':False,
            'tags':['文化'],'setting':'室內','walkMeters':sum(row['meters'] for row in legs),'source':venue['source'],
            'price':venue['admission']['price'] if isinstance((venue.get('admission') or {}).get('price'),int) else None,
            'admission':{'label':venue['admission']['label'],'note':venue['admission'].get('note'),'source':venue['admission']['source'],
                         'checked':venue['admission']['checked']} if venue.get('admission') else None})
        evidence['edges'].extend({key:row[key] for key in ('from','to','mode','seconds','meters','source','retrievedAt')} for row in legs)


class Handler(SimpleHTTPRequestHandler):
    local_ocr = False

    def end_headers(self):
        if RELEASE:
            self.send_header('X-Robots-Tag', 'noindex, nofollow')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()

    def log_request(self, code='-', size='-'):
        if RELEASE:
            self.log_message('HTTP %s', code)
        else:
            super().log_request(code, size)

    def do_POST(self):
        url = urlsplit(self.path)
        if url.path in ('/api/account/login','/api/account/logout'):
            return self.account_post(url.path)
        if url.path == '/api/companion/intent':
            return self.companion_intent()
        if url.path != '/api/local-ocr' or not self.local_ocr:
            return self.send_json({'error':'本機 OCR 服務未開啟'},404)
        if self.headers.get('Sec-Fetch-Site') not in (None,'same-origin') or self.headers.get('X-Node-Local-OCR') != '1':
            return self.send_json({'error':'僅支援同源本機辨識'},403)
        try:
            length = int(self.headers.get('Content-Length') or '0')
            if not 0 < length <= MAX_BYTES:
                return self.send_json({'error':'圖片大小上限為 8 MB'},413)
            if self.headers.get_content_type() not in ('image/jpeg','image/png','image/webp'):
                return self.send_json({'error':'不支援的圖片格式'},415)
            self.connection.settimeout(8)
            raw = self.rfile.read(length)
            if len(raw)!=length:
                return self.send_json({'error':'圖片未完整傳送'},400)
            return self.send_json(recognize(raw,parse_qs(url.query).get('mode',['text'])[0]))
        except ValueError as error:
            return self.send_json({'error':str(error)},400)
        except (TimeoutError,subprocess.TimeoutExpired):
            return self.send_json({'error':'本機辨識逾時'},504)
        except RuntimeError:
            return self.send_json({'error':'本機辨識忙碌，請稍後再試'},429)
        except (OSError,ImportError,subprocess.CalledProcessError):
            return self.send_json({'error':'本機 Tesseract、Pillow 或語系未就緒'},503)

    def companion_intent(self):
        if (self.headers.get('Sec-Fetch-Site') not in (None, 'same-origin') or
                self.headers.get('X-Node-Companion') != '1'):
            return self.send_json({'intent': None}, 403)
        if not companion_configured():
            return self.send_json({'intent': None}, 503)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 2048 or self.headers.get_content_type() != 'application/json':
                return self.send_json({'intent': None}, 400)
            self.connection.settimeout(5)
            body = json.loads(self.rfile.read(size))
            text = body.get('text') if isinstance(body, dict) and set(body) == {'text'} else None
            if not isinstance(text, str) or not 0 < len(text.strip()) <= 200:
                return self.send_json({'intent': None}, 400)
        except (ValueError, OSError):
            return self.send_json({'intent': None}, 400)
        try:
            return self.send_json({'intent': classify(text.strip())})
        except (ValueError, OSError, LookupError, TypeError):
            return self.send_json({'intent': None}, 502)

    def account_post(self, route):
        if (self.headers.get('Sec-Fetch-Site') not in (None, 'same-origin') or
                self.headers.get('X-Node-Account') != '1'):
            return self.send_json({'user': None}, 403)
        cookie = self.headers.get('Cookie')
        if route.endswith('/logout'):
            ACCOUNT.revoke(cookie)
            return self.send_json({'user': None}, cookie=session_cookie())
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 2048 or self.headers.get_content_type() != 'application/json':
                return self.send_json({'user': None}, 400)
            self.connection.settimeout(5)
            form = json.loads(self.rfile.read(size))
            if not isinstance(form, dict):
                return self.send_json({'user': None}, 400)
        except (ValueError, OSError):
            return self.send_json({'user': None}, 400)
        status, token = ACCOUNT.login(form.get('username'), form.get('password'))
        if not token:
            return self.send_json({'user': None}, status)
        ACCOUNT.revoke(cookie)
        return self.send_json({'user': ACCOUNT.name}, cookie=session_cookie(token))

    def do_GET(self):
        url = urlsplit(self.path)
        if RELEASE and url.path == '/':
            self.send_response(302)
            self.send_header('Location', '/apps/web/')
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            return
        if RELEASE and url.path == '/api/preview-status':
            return self.send_json(RELEASE)
        if url.path == '/api/account/session':
            return self.send_json({'available':ACCOUNT.enabled,'user':ACCOUNT.user(self.headers.get('Cookie'))})
        if url.path == '/api/companion/status':
            return self.send_json({'available': companion_configured()})
        if url.path == '/api/corridors':
            return self.send_json({key:{name:corridor[name] for name in ('name','nodes','defaults','venues')}
                                   for key,corridor in CORRIDORS.items()})
        if url.path == '/api/place-facts':
            place_id=parse_qs(url.query).get('id',[''])[0]
            place=next((p for p in LOCAL_PLACES['places'] if p['id']==place_id),None)
            station=next((s for s in LOCAL_PLACES['rail'] if place and s['id']==place.get('station')),None)
            if place is None or station is None or not isinstance(place.get('lat'),(int,float)):
                return self.send_json({'error':'unknown place'},404)
            return self.send_json(MAPS.lookup(place,station))
        if url.path == '/api/boarding-arrivals':
            key=parse_qs(url.query).get('id',[''])[0]
            transfers={'taipei-ncu':BUS_TRANSFER,'thsr-ncu':THSR_TRANSFER}
            if key not in transfers:
                return self.send_json({'error':'unknown corridor'},404)
            return self.send_json(boarding_arrivals(TDX_CLIENT,transfers[key]))
        if url.path == '/api/corridor-evidence':
            query = parse_qs(url.query)
            corridor_id=query.get('id',[''])[0]
            corridor = CORRIDORS.get(corridor_id)
            if corridor is None:
                return self.send_json({'error':'unknown corridor'},404)
            today = datetime.now(ZoneInfo('Asia/Taipei')).date()
            try:
                day = date.fromisoformat(query.get('date',[today.isoformat()])[0]).isoformat()
            except ValueError:
                return self.send_json({'error':'invalid date'},400)
            nodes = {node['id']:node for node in corridor['nodes']}
            overview=query.get('overview',[''])[0]=='1'
            origin=query.get('origin',[corridor['defaults']['origin']])[0]
            destination=query.get('destination',[corridor['defaults']['destination']])[0]
            if origin not in nodes or destination not in nodes or origin==destination:
                return self.send_json({'error':'invalid corridor stations'},400)
            if not today<=date.fromisoformat(day)<=today+timedelta(days=28):
                timetable,scheduled={'status':'outside-date-window'},None
            elif overview:
                timetable,scheduled={'status':'not-requested'},None
            else:
                # Show the rail section even when the final connection is not evidenced.
                last=destination if nodes[destination]['kind']=='rail' else corridor.get('railTransfer','zhongli')
                timetable,scheduled=rail_evidence(TDX_CLIENT,corridor,day,origin,last) if origin!=last else ({'status':'missing-transfer'},None)
            usable=scheduled if scheduled and scheduled['coverage']['destination']==destination else None
            transfer=THSR_TRANSFER if corridor_id=='thsr-ncu' else BUS_TRANSFER
            bus_schedule={'status':'not-requested'}
            if timetable['status']=='missing-transfer' and destination=='ncu':
                checked=int(datetime.now().timestamp()*1000)
                scheduled={'source':'scheduled','provider':'TDX Bus v2','coverage':{'origin':origin,'destination':origin},
                           'serviceDate':day,'asOf':checked,'validUntil':checked+3600000,'edges':[],'places':[],'complete':True}
            if scheduled and not usable and destination=='ncu':
                checked=int(datetime.now().timestamp()*1000)
                transfer=current_transfer_walks(transfer,nodes[scheduled['coverage']['destination']],checked)
                usable,bus_schedule=scheduled_connection(TDX_CLIENT,transfer,BUS_PROFILES,scheduled,day,
                                                         int(datetime.now().timestamp()*1000))
            walks=[walk(nodes[a],nodes[b]) for a,b in corridor['walkPairs']]
            scheduled_visits(usable,day,corridor['venues'],nodes,walks)
            fares={'status':'not-requested'}
            if usable:
                usable,fares=apply_fares(TDX_CLIENT,usable,corridor,transfer)
            guardian={'status':'not-requested'}
            if usable and day==today.isoformat() and query.get('guardian',[''])[0]=='1' and nodes[origin].get('traId'):
                usable,guardian=apply_rail_live(TDX_CLIENT,usable,nodes[origin]['traId'],origin,
                                                int(datetime.now().timestamp()*1000))
            live_bus = {'status':'not-requested'}
            if usable and day==today.isoformat() and query.get('guardian',[''])[0]=='1' and destination=='ncu':
                usable,live_bus=add_observed_bus_connections(TDX_CLIENT,usable,transfer,int(datetime.now().timestamp()*1000))
            conditions={**weather(nodes[corridor['defaults']['weather']]),'station':corridor['defaults']['weather']}
            bike={'status':'not-requested'}
            if usable and day==today.isoformat() and query.get('bike',[''])[0]=='1' and destination=='ncu' and corridor_id in BIKE_ROUTES:
                usable,bike=bike_connection(TDX_CLIENT,usable,BIKE_ROUTES[corridor_id],conditions,int(datetime.now().timestamp()*1000))
            evidence = {
                'transit':{'status':timetable.get('reason',timetable['status']),'readyForPlanning':False,'readyForScheduledPlanning':bool(usable),'feeds':{'timetable':timetable,'busSchedule':bus_schedule,'guardian':guardian,'liveBus':live_bus,'bike':bike,'fares':fares},
                           'health':TDX_CLIENT.health()},
                'busTransfer':transfer,
                'railSection':None if not timetable.get('acceptedTrains') else {'coverage':scheduled['coverage'],'trains':timetable['acceptedTrains']},
                'walks':walks,
                'weather':conditions,
                'venues':corridor['venues'],
                'planning':usable or {'source':'unavailable','complete':False,'edges':[],'places':[]},
            }
            return self.send_json(evidence)
        if not url.path.startswith('/apps/web/'):
            self.send_error(404)
            return
        # Work from the Web root only, including when the request contains traversal.
        target = (ROOT / unquote(url.path).lstrip('/')).resolve()
        if not target.is_relative_to((ROOT/'apps/web').resolve()):
            self.send_error(404)
            return
        if url.path in ('/apps/web/','/apps/web/index.html'):
            body = target if target.is_file() else target/'index.html'
            flags = b'<body data-planning data-local-ocr>' if self.local_ocr else b'<body data-planning>'
            if RELEASE:
                flags=flags[:-1]+b' data-private-preview="'+RELEASE['version'].encode('ascii')+b'">'
            raw = body.read_bytes().replace(b'<body>',flags,1)
            return self.send_data(raw,'text/html; charset=utf-8')
        super().do_GET()

    def do_HEAD(self):
        self.send_error(405)

    def list_directory(self, path):
        self.send_error(404)
        return None

    def send_json(self, payload, status=200, cookie=None):
        raw = json.dumps(payload,ensure_ascii=False,allow_nan=False).encode()
        self.send_data(raw,'application/json; charset=utf-8',status,cookie)

    def send_data(self, raw, content_type, status=200, cookie=None):
        self.send_response(status)
        self.send_header('Content-Type',content_type)
        if cookie:
            self.send_header('Set-Cookie',cookie)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(raw)))
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            # The client may cancel a previous corridor request while switching routes.
            return


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8080)
    parser.add_argument('--host',default='127.0.0.1',help='Use a trusted, authenticated preview proxy when binding externally')
    parser.add_argument('--local-ocr',action='store_true',help='Enable OCR for local browser requests')
    options = parser.parse_args()
    Handler.local_ocr = options.local_ocr
    with ThreadingHTTPServer((options.host,options.port),partial(Handler,directory=str(ROOT))) as server:
        print(f'NODE planning on port {server.server_port}',flush=True)
        server.serve_forever()
