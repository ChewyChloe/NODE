"""Merge scoped government snapshots into existing NODE assets. No geocoding by name."""
import argparse
from datetime import datetime
import hashlib
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[3]
ASSETS = ROOT / 'apps/web/assets/data'
BASE = 'https://media.taiwan.net.tw/XMLReleaseALL_public/v2.0/Zh_tw/'
DATASET = {'Attraction':'https://data.gov.tw/dataset/7777',
           'Restaurant':'https://data.gov.tw/dataset/7779',
           'Event':'https://data.gov.tw/dataset/7778'}
# Each retained ID anchors one provider's coordinates and postal address to a reviewed corridor stop.
PLACES = [
    ('Attraction_379000000A_001546','taipei','書店街','戶外'),
    ('Attraction_382000000A_400300','fuzhou','圖書館','室內'),
    ('Restaurant_376430000A_001670','zhongli','咖啡廳','室內'),
    ('Attraction_379000000A_001733','taipei','公園','戶外'),
    ('Attraction_379000000A_000032','taipei','美術館','室內'),
    ('Attraction_A25000000E_000100','taipei','地方工藝','室內'),
    ('Attraction_379000000A_001798','wanhua','文化市場','室內'),
    ('Attraction_379000000A_000235','wanhua','展覽','室內'),
    ('Attraction_379000000A_000207','wanhua','公園','戶外'),
    ('Attraction_382000000A_302758','banqiao','公共空間','戶外'),
    ('Attraction_382000000A_112404','banqiao','展覽','室內'),
    ('Attraction_382000000A_109673','banqiao','文化資產','戶外'),
    ('Attraction_382000000A_403472','fuzhou','公園','戶外'),
    ('Attraction_382000000A_109757','fuzhou','公園','戶外'),
    ('Attraction_382000000A_110604','shulin','步道','戶外'),
    ('Attraction_382000000A_109833','shanjia','公園','戶外'),
    ('Attraction_382000000A_402118','shanjia','鐵道文化','戶外'),
    ('Attraction_382000000A_403560','yingge','美術館','室內'),
    ('Attraction_382000000A_112412','yingge','文化資產','戶外'),
    ('Restaurant_376430000A_001649','fengming','地方商家','室內'),
    ('Attraction_376430000A_001423','taoyuan','鐵道文化','室內'),
    ('Attraction_376430000A_001424','taoyuan','展覽','室內'),
    ('Restaurant_376430000A_000016','taoyuan','特色餐飲','室內'),
    ('Restaurant_376430000A_002822','neili','甜品','室內'),
    ('Restaurant_A55000000A_002680','neili','特色餐飲','室內'),
    ('Attraction_376430000A_000997','zhongli','文化資產','室內'),
    ('Attraction_376430000A_001378','zhongli','展覽','室內'),
    ('Restaurant_376430000A_001917','zhongli','特色餐飲','室內'),
    ('Attraction_376430000A_000104','ncu','校園','戶外'),
]
EVENTS = {
    'Event_382000000A_003888':('ceramics','展覽'),
    'Event_382000000A_004106':('ceramics','展覽'),
    'Event_382000000A_004127':('tour-attraction_382000000a_112404','文化活動'),
    'Event_382000000A_004082':('tour-attraction_382000000a_109673','展覽'),
    'Event_382000000A_004068':(None,'祭典'),
    'Event_376430000A_007145':(None,'展覽'),
    'Event_376430000A_007114':(None,'地方活動'),
    'Event_376430000A_007147':(None,'展覽'),
}
LICENSE = '政府資料開放授權條款第 1 版（觀光署供應資料）'


def snapshot(directory, kind, fetched):
    archive = directory / (kind + '.zip')
    with zipfile.ZipFile(archive) as bundle:
        document = json.loads(bundle.read(kind + 'List.json'))
    records = document[kind + 's']
    indexed = {}
    for row in records:
        identifier = row[kind + 'ID']
        if identifier in indexed and row != indexed[identifier]:
            indexed[identifier] = None
        elif identifier not in indexed:
            indexed[identifier] = row
    return indexed, {'download':BASE+kind+'-json.zip','count':len(records),
                     'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),
                     'sourceUpdated':document['UpdateTime'],'fetchedAt':fetched,'license':LICENSE}


def href(row, kind):
    website = row.get('WebsiteURL')
    return website if isinstance(website,str) and website.startswith('https://') else BASE+kind+'-json.zip'


def dump(path, value):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory',type=Path)
    parser.add_argument('--fetched-at',required=True)
    args=parser.parse_args()
    fetched=datetime.fromisoformat(args.fetched_at)
    if fetched.tzinfo is None:
        parser.error('fetched-at needs a timezone')
    source={kind:snapshot(args.directory,kind,fetched.isoformat()) for kind in ('Attraction','Restaurant','Event')}
    catalog=json.loads((ASSETS/'local-places.json').read_text())
    fresh=[]
    for identifier,station,category,setting in PLACES:
        kind=identifier.split('_')[0]
        item=source[kind][0][identifier]
        postal=item['PostalAddress']
        lat,lon=float(item['PositionLat']),float(item['PositionLon'])
        if not (24.8<lat<25.15 and 121.05<lon<121.64 and postal.get('Town')):
            raise ValueError(f'Missing corridor coordinates or town: {identifier}')
        fresh.append({'id':'tour-'+identifier.lower(),'name':item[kind+'Name'],'kind':'place','station':station,
                      'district':postal['Town'],'address':postal.get('StreetAddress') or None,'type':category,
                      'lat':lat,'lon':lon,'setting':setting,'source':href(item,kind),'externalId':identifier,
                      'sourceKind':'tourism-open-data','checkedOn':fetched.date().isoformat(),'sourceUpdated':item['UpdateTime'],
                      'trust':'verified-static','license':LICENSE,'openState':'unknown','price':None,'hours':None,
                      'summary':'觀光署公開資料收錄，實際開放與費用請以場館或店家公告為準。'})
    known={row['id']:row for row in catalog['places'] if row.get('sourceKind')!='tourism-open-data'}
    known.update({place['id']:place for place in fresh})
    catalog['places']=list(known.values())
    # Exact provider references are reviewed manually. A missing match remains a list-only event.
    events=[]
    for identifier,(place_id,category) in EVENTS.items():
        item=source['Event'][0][identifier]
        place=known.get(place_id)
        if place and item['PostalAddress'].get('Town')!=place['district']:
            raise ValueError(f'Event venue district differs: {identifier}')
        events.append({'id':'tour-'+identifier.lower(),'title':item['EventName'],'start':item['StartDateTime'][:10],
                       'end':item['EndDateTime'][:10],'status':{'EventCancelled':'cancelled',
                       'EventPostponed':'postponed','EventScheduled':'scheduled'}.get(item['EventStatus'],'unknown'),
                       'venue':place['name'] if place else item['PostalAddress'].get('StreetAddress'),
                       'placeId':place_id,'category':category,'originalSource':href(item,'Event'),
                       'sourceUpdated':item['UpdateTime'],'providerWindow':{'from':item['StartDateTime'],'to':item['EndDateTime']},
                       'sourceAddress':item['PostalAddress'].get('StreetAddress'),'retrievedAt':fetched.isoformat(),
                       'price':'免費' if str(item.get('IsAccessibleForFree'))=='1' else None})
    (ASSETS/'local-places.json').write_text(json.dumps(catalog,ensure_ascii=False,separators=(',',':'))+'\n')
    dump(ASSETS/'activities-tourism.json',{'source':'交通部觀光署','sourceURL':DATASET['Event'],'license':LICENSE,
         'retrievedAt':fetched.isoformat(),'items':events})
    dump(ROOT/'docs/core-integration/p6/source-receipt.json',{kind:meta for kind,(_,meta) in source.items()})


if __name__=='__main__':
    main()
