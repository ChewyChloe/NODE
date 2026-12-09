"""Build the phase-one Taoyuan story set (桃園、內壢、中壢) from a 桃園觀光導覽網 Open API snapshot.

Run from the repository root:
  python3 services/planning/tools/build_taoyuan_stories.py SNAPSHOT_DIR --checked-on 2026-12-09

SNAPSHOT_DIR holds the pages of https://travel.tycg.gov.tw/open-api/zh-tw/Travel/Attraction?page=N
saved as ap1.xml, ap2.xml, ... Hours, tickets, addresses, coordinates and notices are copied from
the snapshot as published. Story text is a short paraphrase of the official description and
names its source. A story without an official record stays 'pending-official' with no location.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[3]
ASSETS = ROOT / 'apps/web/assets/data'
API = 'https://travel.tycg.gov.tw/open-api/zh-tw/Travel/Attraction'
PAGE = 'https://travel.tycg.gov.tw/zh-tw/travel/attraction/'
TOURISM = 'https://media.taiwan.net.tw/XMLReleaseALL_public/v2.0/Zh_tw/Attraction-json.zip'

REGIONS = [
    {'id': 'taoyuan', 'name': '桃園', 'station': 'taoyuan', 'stationName': '桃園車站', 'city': '桃園市', 'district': '桃園區',
     'phase': 1, 'lead': '車站前後走得到的舊城：鐵道倉庫、日式宿舍、百年大廟與文學館。'},
    {'id': 'neili', 'name': '內壢', 'station': 'neili', 'stationName': '內壢車站', 'city': '桃園市', 'district': '中壢區',
     'phase': 1, 'lead': '通勤族天天經過的一站。地方歷史與公園資料仍在補官方來源。'},
    {'id': 'zhongli', 'name': '中壢', 'station': 'zhongli', 'stationName': '中壢車站', 'city': '桃園市', 'district': '中壢區',
     'phase': 1, 'lead': '火車站前的商圈旁，藏著三組日式老屋與一條整治後的老街溪。'},
]
# 鶯歌、鳳鳴車站位於新北市鶯歌區，不屬於桃園市；只列在路廊，不列入桃園探索區。
OUTSIDE = [{'station': 'yingge', 'city': '新北市', 'district': '鶯歌區'},
           {'station': 'fengming', 'city': '新北市', 'district': '鶯歌區'}]

# (story id, Open API Id or None, local place id or None, station, theme, type, setting, era, story, tags)
STORIES = [
    ('rail-vision', '1423', 'tour-attraction_376430000a_001423', 'taoyuan', '1936 年的鐵道倉庫，怎麼變成認識軌道的場館', '鐵道文化', '室內', 1936,
     '這棟和洋折衷的建築，原本是 1936 年興建的鐵道舊倉庫，2016 年指定為歷史建築。修復後改作軌道願景館，'
     '展示桃園鐵路地下化與捷運的規劃，館內還有等比例重現的桃園舊火車站。',
     ['鐵道', '歷史建築', '親子']),
    ('art-77', '1424', 'tour-attraction_376430000a_001424', 'taoyuan', '日式宿舍與文創空間的再生', '藝文街區', '室內', None,
     '前身是桃園警察局的日式宿舍群，就在桃園車站前的商圈裡。市府修復後改作文創園區，'
     '用展覽、藝文表演和市集讓老宿舍重新有人走動。',
     ['日式宿舍', '藝文', '市集']),
    ('jingfu-temple', '13', 'tour-attraction_376430000a_000013', 'taoyuan', '舊城街區與地方信仰', '宮廟', '戶外', None,
     '桃園人口中的「大廟」，是百年來的地方信仰中心。每年開漳聖王聖誕與祈福建醮時，'
     '舊城街區鑼鼓喧天，像一場地方的民俗節慶。',
     ['信仰', '舊城', '節慶']),
    ('literature', '2396', 'tycg-attraction-2396', 'taoyuan', '城市中的文學記憶', '文學館', '室內', None,
     '保存桃園在地文學資產的場館，也想讓舊城重新熱鬧起來。館內持續辦展覽與推廣活動，'
     '並和周邊的文化據點串在一起。',
     ['文學', '舊城', '閱讀']),
    ('neili-village', None, None, 'neili', '從早期中壢十二庄認識內壢的地方發展', '地方歷史', '戶外', 1901,
     '「壢」指地面凹下的澗谷地，內壢就是內側的澗谷。這一帶屬埔心溪源流，日治時期稱內壢庄，'
     '範圍約是中壢區東部與桃園區交界處。內壢車站 1901 年設站時叫崁仔腳驛，1919 年遷到埔頂與內壢交界，'
     '1953 年（民國 42 年）才改名內壢。戰後內壢庄劃為內壢、成功、福德、中原、忠孝、復興、復華、文化、和平、內定等 10 里。',
     ['地方歷史', '中壢十二庄', '車站']),
    ('neili-park', None, 'tycg-playground-16', 'neili', '通勤站附近的日常休憩空間', '公園', '戶外', None,
     '中壢區文化路上的社區公園，以交通教育為主題，有組合遊具、天幕籃球場與公廁，旁邊設有 YouBike 站。'
     '遊具設計給 2 到 12 歲的孩子，由中壢區公所維護管理。',
     ['公園', '日常', '交通教育']),
    ('zhongping-story', '997', 'tour-attraction_376430000a_000997', 'zhongli', '日式老屋與過往居民的生活', '日式老屋', '室內', 1930,
     '1930 年興建的雙併日式宿舍，早期住著兩戶公務員家庭。屋瓦、窗櫺、拉門與樑柱多是日治時期的原件，'
     '2010 年（民國 99 年）登錄歷史建築，文化局修復後成為認識中壢日常生活的「城市文化客廳」。',
     ['日式老屋', '歷史建築', '生活']),
    ('lijing', '1572', 'tour-attraction_376430000a_001572', 'zhongli', '警察宿舍群與城市歷史', '日式老屋', '室內', 1941,
     '1941 年興建的中壢郡役所官舍，日治時期起由臺灣人警察家族居住，戰後見證了中壢事件。'
     '2012 年登錄歷史建築，2019 年開館，展示中壢的發展與臺灣民主發展史。',
     ['警察宿舍', '民主', '歷史建築']),
    ('lixiao-forest', '1571', 'tour-attraction_376430000a_001571', 'zhongli', '百年教職員宿舍與地方教育記憶', '日式老屋', '室內', None,
     '由百年教師宿舍活化而成的親子共學空間。講座、繪本故事、食育與手作課，讓學習走出課本。',
     ['教師宿舍', '親子', '繪本']),
    ('laojie-river', '602', 'tour-attraction_376430000a_000602', 'zhongli', '城市水岸與環境教育', '河川教育', '室內', None,
     '全臺第一座以河川為主題的環境教育場域。從室外水岸到室內展示，說明老街溪的過去、整治與現在，'
     '也不定期辦河畔市集、淨溪與手作活動。',
     ['河川', '環境教育', '水岸']),
    ('zhongping-shops', '967', 'tour-attraction_376430000a_000967', 'zhongli', '火車站前的商業與生活文化', '商圈', '戶外', None,
     '中壢車站前站出口步行約一分鐘就到，有「桃園西門町」之稱。服飾、古早味和異國料理都集中在這一帶。',
     ['商圈', '小吃', '車站前']),
]
# Neili records come from sources outside the tourism API, kept with their provenance.
LOCAL = {
    'neili-village': {
        'name': '內壢庄', 'district': '中壢區', 'placeId': None, 'lat': None, 'lon': None, 'hours': None, 'ticket': None,
        'source': {'provider': '桃園市中壢區戶政事務所・線上檔案風華展「十二庄大小事－漫步澗仔壢」',
                   'url': 'https://www.zhongli-hro.tycg.gov.tw/News_Photo_Content.aspx?n=12615&s=1100124',
                   'urlNote': '網頁說明展覽介紹中壢十二庄各里名由來與景點；「拾貳、內壢庄」看板內容依使用者提供的展覽照片轉錄。',
                   'related': [{'title': '國家文化記憶庫「中壢郡中壢庄內壢」（臺灣文獻館文獻檔案，1931 年，CC BY-NC 3.0 TW）',
                                'url': 'https://tcmb.culture.tw/zh-tw/detail?indexCode=CultureMemory_FC&id=00011237004'},
                               {'title': '芋傳媒專欄〈內壢鬧獨立的省思〉（2022-05-24，評論文章，僅作背景參考）',
                                'url': 'https://taronews.tw/2022/05/24/834025/'}],
                   'modified': '2026-01-01T00:00:00+08:00'},
        'sourceNote': '看板記載民國 35 年後劃為 10 里；2022 年專欄引用社區地圖列出今日 11 里（多興華里），故事採看板說法。',
        'status': 'verified',
        'statusNote': '依中壢區戶政事務所展覽看板改寫，年代與里名照錄。內壢庄沒有單一地點，打卡以內壢車站為準。'},
    'neili-park': {
        'name': '文化公園', 'aka': '內壢文化公園', 'district': '中壢區', 'address': '文化路399號',
        'lat': 24.98004293699422, 'lon': 121.24921543105188, 'hours': None, 'ticket': None,
        'source': {'provider': '桃園市政府工務局・桃園市共融遊戲場網站', 'url': 'https://playfulpark-taoyuan.tycg.gov.tw/playgrounds/16',
                   'modified': None},
        'status': 'verified',
        'statusNote': '位置與設施依市府遊戲場網站；網站未列開放時間，現場狀況以公所公告為準。'},
}
# Dated milestones stated in the official descriptions (桃園觀光導覽網 or 觀光署 cross-check). Nothing inferred.
TIMELINE = {
    'neili-village': [(1901, '崁仔腳驛設站（今內壢車站）'), (1919, '車站遷至埔頂與內壢交界'), (1953, '站名改為內壢（民國 42 年）')],
    'zhongping-story': [(1930, '雙併日式宿舍興建'), (2010, '登錄為歷史建築（民國 99 年）')],
    'rail-vision': [(1936, '鐵道舊倉庫興建'), (2016, '指定為歷史建築，修復後設軌道願景館')],
    'lijing': [(1941, '中壢郡役所官舍興建'), (2012, '登錄為歷史建築'), (2019, '修復完成後開館')],
}
STAMPS = {'rail-vision': 'rail-vision', 'art-77': 'art-77', 'jingfu-temple': 'jingfu-temple', 'literature': 'literature',
          'neili-village': 'neili-village', 'neili-park': 'neili-park', 'zhongping-story': 'zhongping-story', 'lijing': 'lijing',
          'lixiao-forest': 'lixiao-forest', 'laojie-river': 'laojie-river', 'zhongping-shops': 'zhongping-shops'}
ART = {'rail-vision': 'prints/01-railway-warehouse', 'art-77': 'prints/02-arts-77', 'jingfu-temple': 'prints/03-jingfu-temple', 'literature': 'prints/04-literature-house', 'neili-village': 'prints/05-neili-village', 'neili-park': 'prints/06-neili-cultural-park', 'zhongping-story': 'prints/07-zhongping-story-house', 'lijing': 'prints/08-lijing-housing', 'lixiao-forest': 'prints/09-story-forest', 'laojie-river': 'prints/10-laojie-river', 'zhongping-shops': 'prints/11-zhongping-shopping'}


def text(node, tag):
    found = node.find(tag)
    return re.sub(r'\s+', ' ', found.text).strip() if found is not None and found.text else ''


def read_snapshot(directory):
    records, digest, declared = {}, hashlib.sha256(), None
    pages = sorted(directory.glob('ap*.xml'), key=lambda p: int(re.sub(r'\D', '', p.stem)))
    for page in pages:
        raw = page.read_bytes()
        digest.update(raw)
        root = ET.fromstring(raw)
        declared = declared or {'total': int(text(root.find('Declaration'), 'Total')),
                                'updated': text(root.find('Declaration'), 'Updated')}
        for info in root.findall('Info'):
            records[text(info, 'Id')] = info
    if len(records) != declared['total']:
        raise SystemExit(f"Snapshot has {len(records)} of {declared['total']} records; fetch every page first")
    return records, {'api': API, 'pages': len(pages), 'records': len(records), 'declaredUpdated': declared['updated'],
                     'sha256': digest.hexdigest()}


def modified(value):
    match = re.match(r'(\d{4})/(\d{2})/(\d{2}) (\d{2}:\d{2}:\d{2})', value)
    return f'{match[1]}-{match[2]}-{match[3]}T{match[4]}+08:00' if match else None


def notices(remind):
    # Official notices arrive as one run of text with ￭/■/1. markers; links go to the source page instead.
    remind = re.sub(r'https?://\S+?(?=[\u4e00-\u9fff]|$)', '（預約表單見官方頁面）。', remind)
    lines = [re.sub(r'^\d\.\s*', '', line).strip() for line in re.split(r'[￭■]|(?<=\D)\d\.(?=\D)', remind)]
    return [line for line in lines if line] or None


def free(ticket):
    return bool(ticket) and '免' in ticket and not re.search(r'\d+\s*元', ticket)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot_directory', type=Path)
    parser.add_argument('--checked-on', required=True)
    args = parser.parse_args()
    records, receipt = read_snapshot(args.snapshot_directory)
    catalog = json.loads((ASSETS / 'local-places.json').read_text(encoding='utf-8'))
    places = {row['id']: row for row in catalog['places']}
    stories = []
    for story_id, api_id, place_id, station, theme, category, setting, era, body, tags in STORIES:
        entry = {'id': story_id, 'station': station, 'city': '桃園市', 'theme': theme, 'type': category, 'tags': tags,
                 'era': era, 'art': f'assets/taoyuan/{ART[story_id]}.webp', 'stamp': f'assets/taoyuan/stamps/{STAMPS[story_id]}.webp',
                 'artSource': '使用者提供插畫（無文字）', 'checkedOn': args.checked_on,
                 'timeline': [{'year': y, 'event': e} for y, e in TIMELINE.get(story_id, [])]}
        if not api_id:
            entry.update({**LOCAL[story_id], 'story': body, 'placeId': place_id})
            stories.append(entry)
            if place_id:
                current = places.get(place_id, {})
                places[place_id] = {**current, 'id': place_id, 'name': entry['name'], 'kind': 'place', 'station': station,
                                    'district': entry['district'], 'address': entry['address'], 'type': category,
                                    'lat': entry['lat'], 'lon': entry['lon'], 'setting': setting, 'source': entry['source']['url'],
                                    'externalId': 'TYCG_Playground_16', 'sourceKind': 'tycg-playfulpark', 'checkedOn': args.checked_on,
                                    'sourceUpdated': None, 'trust': 'verified-static', 'license': '桃園市政府網站公開資訊；授權條款待核對',
                                    'openState': 'unknown', 'price': None, 'hours': None, 'ticket': None, 'hoursSource': None,
                                    'storyId': story_id, 'art': entry['art'], 'summary': body}
            continue
        info = records[api_id]
        lat, lon = float(text(info, 'North-Latitude')), float(text(info, 'East-Longitude'))
        if text(info, 'District') not in ('桃園區', '中壢區'):
            raise SystemExit(f'{api_id} is outside the phase-one districts')
        hours, ticket = text(info, 'Open-Time') or None, text(info, 'Ticket') or None
        entry.update({'name': text(info, 'Name'), 'district': text(info, 'District'), 'address': text(info, 'Address'),
                      'lat': lat, 'lon': lon, 'placeId': place_id, 'story': body, 'hours': hours, 'ticket': ticket,
                      'notice': notices(text(info, 'Remind')), 'phone': text(info, 'Phone') or None,
                      'source': {'provider': '桃園市政府觀光旅遊局・桃園觀光導覽網', 'url': PAGE + api_id, 'api': API,
                                 'modified': modified(text(info, 'Modified'))},
                      'status': 'verified', 'statusNote': '官方資料已查核；開放時間為例行時段，當日公休與臨時異動仍以場館公告為準。'})
        if story_id == 'rail-vision':
            entry['sourceNote'] = '官方資料記載為「鐵道舊倉庫」，未見「肥料倉庫」說法，故採官方用語。'
        if story_id == 'zhongping-shops':
            entry['statusNote'] = '商圈沒有統一開放時間，以各店營業時間為準。'
        stories.append(entry)
        # Keep the browsing catalog in step: hours, tickets and notices come from the city API as published.
        current = places.get(place_id, {})
        places[place_id] = {**current, 'id': place_id, 'name': entry['name'], 'kind': 'place', 'station': station,
                            'district': entry['district'], 'address': entry['address'], 'type': category,
                            'lat': lat, 'lon': lon, 'setting': setting, 'source': PAGE + api_id,
                            'externalId': current.get('externalId') or f'TYCG_Attraction_{api_id}',
                            'sourceKind': current.get('sourceKind') or 'tycg-open-api', 'checkedOn': args.checked_on,
                            'sourceUpdated': entry['source']['modified'], 'trust': 'verified-static',
                            'license': current.get('license') or '桃園觀光導覽網公開資料；授權條款待核對',
                            'openState': 'scheduled' if hours and story_id != 'zhongping-shops' else 'unknown',
                            'price': 0 if free(ticket) else None, 'hours': hours, 'ticket': ticket,
                            'hoursSource': PAGE + api_id, 'storyId': story_id, 'art': entry['art'],
                            'summary': body}
    catalog['places'] = list(places.values())
    (ASSETS / 'local-places.json').write_text(json.dumps(catalog, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    output = {'version': 1, 'checkedOn': args.checked_on, 'source': receipt, 'crossCheck': TOURISM,
              'license': '桃園觀光導覽網公開資料；桃園市政府資料開放平臺查核當日無法連線，授權條款待核對',
              'regions': REGIONS, 'outsideTaoyuan': OUTSIDE, 'stories': stories}
    (ASSETS / 'taoyuan-stories.json').write_text(json.dumps(output, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(stories), 'stories;', sum(s['status'] == 'verified' for s in stories), 'verified')


if __name__ == '__main__':
    main()
