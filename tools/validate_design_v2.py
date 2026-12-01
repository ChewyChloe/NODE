"""Validate v2 deliverable completeness and immutable local font evidence."""
from pathlib import Path
from urllib.parse import unquote
import hashlib
import json
import re
import struct
ROOT=Path(__file__).resolve().parents[1]
def main():
    base=ROOT/'docs/prototypes/v2'
    directions=['pocket','garden','post']
    screens=['home','map','detail','journey','passport','share']
    result=json.loads((ROOT/'docs/design-v2/validation-results.json').read_text())
    assert result['status']=='Passed' and not result['page_errors'] and not result['external_requests']
    assert all(any(c.startswith(d+': all six') for c in result['checks']) for d in directions)
    for d in directions:
        for s in screens:
            for suffix in ['', '-wireframe']:
                p=base/f'captures/{d}-{s}{suffix}.png'
                assert p.is_file() and p.stat().st_size>1000,p
        for name in ['moodboard','desktop-review','share-export']:
            p=base/f'captures/{d}-{name}.png';assert p.is_file(),p
        raw=(base/f'captures/{d}-share-export.png').read_bytes()
        assert struct.unpack('>II',raw[16:24])==(1080,1920)
    for name in ['DIRECTIONS.md','CHARACTERS.md','ILLUSTRATION_AND_COPY.md','REVIEW.md']:
        assert (ROOT/'docs/design-v2'/name).stat().st_size>400,name
    fonts=base/'assets/fonts';manifest=json.loads((fonts/'manifest.json').read_text())
    for f in manifest['fonts']:
        assert hashlib.sha256((fonts/f['file']).read_bytes()).hexdigest()==f['output_sha256']
    for name in ['huninn-OFL.txt','noto-OFL.txt']:assert 'SIL OPEN FONT LICENSE' in (fonts/name).read_text()
    # All HTML/CSS/module local source references resolve, including the review gallery.
    for p in base.glob('*'):
        if p.suffix not in ['.html','.css','.js']:continue
        text=p.read_text()
        refs=re.findall(r'(?:src|href)="([^"${}]+)"',text)+re.findall(r"from ['\"]([^'\"]+)['\"]",text)
        for target in refs:
            if target.startswith(('#','http:','https:','blob:','data:')):continue
            assert (p.parent/unquote(target.split('#')[0])).is_file(),(p,target)
    css=(base/'styles.css').read_text()
    assert not re.search(r'#[0]{3}(?:[;\s}]|[0]{3})',css)
    assert all(x not in css for x in ['MingLiU','Microsoft JhengHei','DFKai-SB'])
    print(json.dumps({'status':'Passed','mobile_screens':18,'wireframes':18,'moodboards':3,'actual_share_exports':3,'checks':['browser workflow evidence','all capture artifacts','local HTML/module references','font SHA-256 and license notices','v2 documentation','no pure-black CSS or banned fonts']},ensure_ascii=False))
if __name__=='__main__':main()
