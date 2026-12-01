"""Read-only Phase 0 source probe; no credentials, no paid APIs, no app integration.

Do not archive provider bodies in the repository. Record hashes and schema/quality
observations only. The source pages document Government Open Data License v1.
"""
from datetime import datetime, timezone
from pathlib import Path
from collections import defaultdict, Counter
import hashlib
import io
import json
import urllib.request
import zipfile

ROOT=Path(__file__).resolve().parents[1]
CULTURE='https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=all'
TOURISM='https://media.taiwan.net.tw/XMLReleaseAll_public/v2.0/Zh_tw/Event-json.zip'

def read(url):
    request=urllib.request.Request(url,headers={'User-Agent':'NODE Phase0 public-source research'})
    with urllib.request.urlopen(request,timeout=30) as response:
        body=response.read(12_000_001)
        if len(body)>12_000_000:
            raise ValueError('Source exceeds research size limit')
        return body,{'url':url,'http_status':response.status,
                     'fetched_at':datetime.now(timezone.utc).isoformat(),
                     'bytes':len(body),'sha256':hashlib.sha256(body).hexdigest()}

def main():
    raw,culture=read(CULTURE)
    activities=json.loads(raw)
    assert isinstance(activities,list) and activities
    assert all(isinstance(x,dict) and isinstance(x.get('UID'),str)
               and isinstance(x.get('title'),str) and isinstance(x.get('showInfo'),list)
               for x in activities)
    groups=defaultdict(list)
    for x in activities:groups[x['UID']].append(x)
    duplicates=[v for v in groups.values() if len(v)>1]
    differences=Counter(k for group in duplicates for k in group[0]
                        if any(item.get(k)!=group[0].get(k) for item in group[1:]))
    culture.update(status='Verified source retrieval and minimal schema only',
                   rows=len(activities),unique_uid=len(groups),duplicate_uid_groups=len(duplicates),
                   excess_rows=sum(len(g)-1 for g in duplicates),
                   exact_duplicate_groups=sum(len({json.dumps(x,sort_keys=True) for x in group})==1 for group in duplicates),
                   differing_fields=dict(differences),fields=sorted(activities[0]),
                   integration_status='Not Implemented',
                   note='Repeated UID may reflect multiple categories/sessions; preserve evidence and union category/session identities rather than last-write-wins.')
    raw,tourism=read(TOURISM)
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        info=archive.getinfo('EventList.json')
        if info.file_size>12_000_000:raise ValueError('Uncompressed source exceeds limit')
        data=json.loads(archive.read(info).decode('utf-8-sig'))
    events=data['Events']
    assert isinstance(events,list) and events
    assert all(isinstance(e.get('EventID'),str) and isinstance(e.get('EventName'),str) for e in events)
    tourism.update(status='Verified source retrieval and minimal schema only',rows=len(events),
                   unique_id=len({e['EventID'] for e in events}),fields=sorted(events[0]),
                   source_update_time=data.get('UpdateTime'),update_interval=data.get('UpdateInterval'),
                   integration_status='Not Implemented',
                   note='Source freshness timestamp is not proof every event is open or uncancelled; future business validation must inspect EventStatus and sessions.')
    result={'scope':'public-source technical research, not application integration',
            'culture':culture,'tourism':tourism,
            'limitations':['No guarantee of current business/event status','No paid or authenticated transit/weather/API calls','No raw source payload committed']}
    (ROOT/'docs/research/public-source-probes.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'culture':{'rows':culture['rows'],'unique_uid':culture['unique_uid'],'differing_fields':culture['differing_fields']},'tourism':{'rows':tourism['rows'],'unique_id':tourism['unique_id']},'status':'Passed source retrieval/minimal shape checks only'},ensure_ascii=False))

if __name__=='__main__':main()
