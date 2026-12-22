"""Merge the Taoyuan City attraction feed into apps/web/assets/data/taoyuan-places.json.

    python3 -I services/planning/tools/import_taoyuan_attractions.py PAGES_DIR --fetched-at 2026-12-22

PAGES_DIR holds pN.xml from https://travel.tycg.gov.tw/open-api/zh-tw/Travel/Attraction?page=N .
Records are joined on the city's own attraction number, then on name and distance; nothing is added twice.
Hours become weekly slots only when every clause is understood. Anything else keeps the source text.
"""
import argparse
import collections
import json
import math
import pathlib
import re
import unicodedata
import xml.etree.ElementTree as ElementTree

CATALOG = pathlib.Path(__file__).resolve().parents[3] / 'apps/web/assets/data/taoyuan-places.json'
FEED = 'https://travel.tycg.gov.tw/open-api/zh-tw/Travel/Attraction'
DAYS = '一二三四五六日'
CLOCK = r'(上午|早上|下午|晚上|中午)?(\d{1,2}):?(\d{2})'
SPAN = re.compile(CLOCK + '-' + CLOCK)
DAY = '(?:每?(?:週|星期))'
CLOSED = '(?:固定|全天)?(?:公休|休園|休館|休息|休)日?'
HOLIDAY = re.compile('國定|除夕|初[一二三]|春節|過年|連續假|連假|例假日|補班|天災|選舉|颱風|另行公告')
REMARK = re.compile('^(?:最[後晚]入[場館園]|售票|停止售票|截止|.*(?:截止|截止售票|停止入[館園場])$)')


def clean(text):
    text = unicodedata.normalize('NFKC', text or '')
    text = re.sub(r'[ \t\r]*\n[ \t\r]*', ';', text)
    text = re.sub(r'(?:禮拜|星期|週|周)[日天]', '週日', text).replace('周', '週').replace('星期', '週').replace('禮拜', '週')
    text = re.sub(r'[~–—―−﹣〜～至到]', '-', text)
    text = re.sub(r'(\d{1,2})點(?!\d)', r'\1:00', text)
    return re.sub(r'\s+', '', text)


def span(groups):
    out = []
    for half, hour, minute in (groups[:3], groups[3:6]):
        hour, minute = int(hour), int(minute)
        if half in ('下午', '晚上') and hour < 12:
            hour += 12
        if minute > 59 or hour > 24:
            return None
        out.append(hour * 60 + minute)
    return out if out[0] < out[1] <= 1440 else None


def day_set(text):
    """Weekday numbers named by the whole text, or None."""
    text = re.sub('每週', '週', text.strip(':'))
    if text in ('每日', '每天', '全年無休', '天天'):
        return set(range(7))
    if text == '平日':
        return set(range(5))
    if text in ('假日', '六日', '週六日', '週末'):
        return {5, 6}
    match = re.fullmatch('週([一二三四五六日])-週?([一二三四五六日])', text)
    if match:
        first, last = DAYS.index(match[1]), DAYS.index(match[2])
        return {(first + i) % 7 for i in range((last - first) % 7 + 1)}
    if re.fullmatch('(?:週?[一二三四五六日][及和與、/]?)+', text) and '週' in text:
        return {DAYS.index(d) for d in re.findall('[一二三四五六日]', text)}
    return None


def parse_hours(raw):
    """[[start, end], ...] per weekday (Monday first; [] is closed), or None when any clause is unclear."""
    text = clean(raw)
    if re.fullmatch('(?:園區)?(?:全年無休)?[,、(]*(?:24小時|全天候?|全日)(?:皆可|均)?(?:開放|營業)?[)。]?(?:[,、]?全年無休)?', text):
        return [[[0, 1440]] for _ in range(7)]
    week, closed, bare, current = {}, set(), [], None
    every_day = '全年無休' in text
    text = re.sub('(?=週[一二三四五六日]:)', ';', text)  # 休息星期二:... glued day lists
    # A comma between weekday names lists days; elsewhere it separates clauses.
    text = re.sub('(?<=週[一二三四五六日])[、,](?=每?週[一二三四五六日](?!:?\\d|-))', '及', text)
    for part in re.split(r'[、,;。■￭•●◆()【】]|(?<=\d\d)/', text):
        part = re.sub('^(?:(?:開放|營業|開館|開園|參觀|園區開放|開店)(?:時間|日)?|時間)[:|]?', '', part).strip(':|')
        if not part or part == '全年無休':
            continue
        while part:
            # Several clauses can be glued together: 週一-週五09:00-18:00週六-週日09:00-17:30
            match = SPAN.search(part)
            if not match:
                break
            head = part[:match.start()]
            days = day_set(head) if head else current
            slot = span(match.groups())
            if slot is None or (head and days is None):
                return None
            if days is None:
                bare.append(slot)
            else:
                for day in days:
                    if head and day in week:
                        return None
                    week.setdefault(day, []).append(slot)
                current = days
            part = part[match.end():]
        if not part:
            continue
        match = re.fullmatch(f'(.*?)(?:為|:)?{CLOSED}', part) or re.fullmatch(f'{CLOSED}(?:時間)?:?(.+)', part)
        days = day_set(match[1]) if match and match[1] else None
        if days:
            closed |= days
        elif not (HOLIDAY.search(part) or REMARK.match(part)) or re.search(r'\d{1,2}:\d{2}', part) and not REMARK.match(part):
            return None
    if bare:
        if week or not (closed or every_day):
            return None  # a bare time says nothing about which days
        week = {day: list(bare) for day in range(7) if day not in closed}
    if not week or closed & set(week):
        return None
    result = [sorted(week.get(day, [])) for day in range(7)]
    if any(a[1] > b[0] for slots in result for a, b in zip(slots, slots[1:])):
        return None
    return result


ZIP = {'320': '中壢區', '324': '平鎮區', '325': '龍潭區', '326': '楊梅區', '327': '新屋區', '328': '觀音區', '330': '桃園區',
       '333': '龜山區', '334': '八德區', '335': '大溪區', '336': '復興區', '337': '大園區', '338': '蘆竹區'}
FREE = {'免費', '免門票', '免費入館', '免費入園', '免費參觀', '免費開放', '免費入場'}


def label(text, limit=400):
    return re.sub(r'[ \t\r]+', ' ', (text or '').strip())[:limit] or None


def names(row, tag):
    node = row.find(tag)
    return [''.join(item.itertext()).strip() for item in node] if node is not None else []


def detail(row):
    """City facts for one attraction. Missing facts are listed, never guessed."""
    hours, ticket = label(row.findtext('Open-Time')), label(row.findtext('Ticket'), 300)
    weekly = parse_hours(row.findtext('Open-Time'))
    facilities = names(row, 'Facilities')
    out = {'hours': hours, 'weekly': weekly, 'ticket': ticket, 'free': True if ticket in FREE else None,
           'exceptions': True if hours and HOLIDAY.search(clean(row.findtext('Open-Time'))) else None,
           'accessible': True if '無障礙空間' in facilities else None, 'toilet': True if '廁所' in facilities else None,
           'parking': label(row.findtext('Parking'), 160), 'notes': label(row.findtext('Remind'), 300),
           'phone': re.sub(r'^886-', '0', row.findtext('Phone') or '').strip() or None,
           'classes': [name for name in names(row, 'Classes') if name],
           'cityUrl': 'https://travel.tycg.gov.tw/zh-tw/travel/attraction/' + row.findtext('Id'),
           'cityUpdated': (row.findtext('Modified') or '')[:10].replace('/', '-') or None}
    missing = [name for name, known in (('營業時間', hours), ('費用', ticket), ('無障礙設施', out['accessible']),
                                        ('停車資訊', out['parking']), ('電話', out['phone'])) if not known]
    if hours and not weekly:
        missing.append('分星期時段')
    return {key: value for key, value in out.items() if value not in (None, [])} | {'missing': missing}


def metres(a, b):
    lat = math.radians((a['lat'] + b['lat']) / 2)
    return math.hypot((a['lat'] - b['lat']) * 110950, (a['lon'] - b['lon']) * 111320 * math.cos(lat))


def key(name):
    return re.sub(r'^桃園[:：]|[\s()（）・·\-－]', '', name).replace('臺', '台')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pages', type=pathlib.Path)
    parser.add_argument('--fetched-at', required=True)
    args = parser.parse_args()
    rows = {}
    for path in args.pages.glob('p*.xml'):
        raw = path.read_text(encoding='utf-8')
        if '<!DOCTYPE' in raw or '<!ENTITY' in raw:
            raise SystemExit('refusing XML with a document type: ' + path.name)
        root = ElementTree.fromstring(raw)
        total = int(root.findtext('Declaration/Total'))
        rows |= {row.findtext('Id'): row for row in root.findall('Info')}
    if len(rows) != total:
        raise SystemExit(f'expected {total} attractions, read {len(rows)}')
    catalog = json.loads(CATALOG.read_text())
    fields = set(detail(next(iter(rows.values()))) ) | {'exceptions', 'hours', 'weekly', 'ticket', 'free', 'accessible', 'toilet', 'parking', 'notes', 'phone', 'classes', 'cityUrl', 'cityUpdated', 'missing', 'feeds'}
    places = [{k: v for k, v in place.items() if k not in fields} for place in catalog['places'] if 'tourism' not in place.get('origin', 'tourism') or place.get('origin') != 'taoyuan-city']
    used, how = set(), collections.Counter()
    for place in places:
        number = re.fullmatch(r'tour-attraction_376430000a_0*(\d+)', place['id'])
        identity = number[1] if number and number[1] in rows and rows[number[1]].findtext('Name').strip() == place['name'] else None
        if identity:
            how['number'] += 1
        else:
            near = [i for i, row in rows.items() if key(row.findtext('Name')) == key(place['name']) and
                    metres(place, {'lat': float(row.findtext('North-Latitude')), 'lon': float(row.findtext('East-Longitude'))}) < 1000]
            identity = near[0] if len(near) == 1 and near[0] not in used else None
            how['name' if identity else 'national-only'] += 1
        if identity:
            used.add(identity)
            place |= detail(rows[identity])
        else:
            place['missing'] = ['營業時間', '費用', '無障礙設施', '停車資訊', '電話']
    review = []
    for identity, row in sorted(rows.items(), key=lambda item: int(item[0])):
        if identity in used:
            continue
        try:
            lat, lon = float(row.findtext('North-Latitude')), float(row.findtext('East-Longitude'))
        except (TypeError, ValueError):
            how['no-coordinates'] += 1
            continue
        if not (24.5 < lat < 25.2 and 120.9 < lon < 121.6):
            how['bad-coordinates'] += 1
            continue
        place = {'id': 'tycg-attraction-' + identity, 'name': row.findtext('Name').strip(), 'district': (row.findtext('District') or '').strip() or ZIP.get((row.findtext('Zipcode') or '').strip()[:3], ''),
                 'address': label(row.findtext('Address'), 120), 'lat': lat, 'lon': lon, 'origin': 'taoyuan-city',
                 'source': 'https://travel.tycg.gov.tw/zh-tw/travel/attraction/' + identity,
                 'sourceUpdated': (row.findtext('Modified') or '')[:10].replace('/', '-') or None} | detail(row)
        if not place['district']:
            review.append([place['name'], 'no district, address or postcode'])
            how['no-district'] += 1
            continue
        similar = [p['name'] for p in places if metres(p, place) < 120 and p.get('origin') != 'taoyuan-city' and
                   (key(p['name']) in key(place['name']) or key(place['name']) in key(p['name']))]
        if similar:
            review.append([place['name'], similar])
            how['possible-duplicate'] += 1
            continue
        places.append(place)
        how['new'] += 1
    districts = collections.Counter(place['district'] for place in places)
    if len(districts) != 13:
        raise SystemExit(f'expected 13 districts, found {sorted(districts)}')
    catalog |= {'cityFeed': {'url': FEED, 'license': '政府資料開放授權條款第 1 版（桃園市政府觀光旅遊局）', 'fetchedAt': args.fetched_at, 'total': total},
                'districts': dict(sorted(districts.items())), 'places': places}
    CATALOG.write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + '\n')
    count = lambda name: sum(1 for place in places if place.get(name))
    print(dict(how), 'total', len(places), {name: count(name) for name in ('hours', 'weekly', 'ticket', 'free', 'accessible', 'phone')})
    print('left out for review:', review)


if __name__ == '__main__':
    main()
