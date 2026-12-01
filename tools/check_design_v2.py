"""Phase 0 browser checks and reproducible captures for 3 x 6 v2 design studies.
No product API, location, weather, real travel record or background-guardian claims.
"""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import json
import struct
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'docs/prototypes/v2/captures'
DIRECTIONS=['pocket','garden','post']
SCREENS=['home','map','detail','journey','passport','share']

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):pass

def main():
    OUT.mkdir(exist_ok=True)
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT)))
    thread=Thread(target=server.serve_forever,daemon=True);thread.start()
    base=f'http://127.0.0.1:{server.server_address[1]}'
    url=base+'/docs/prototypes/v2/index.html'
    result={'scope':'v2 design prototype only','status':'Failed','checks':[],'captures':[],
            'not_tested':['real phone/touch hardware','screen reader','production Web Vitals','real routing/API/location','continuous background monitoring']}
    errors=[];external=[]
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
            page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,accept_downloads=True)
            page.on('pageerror',lambda error:errors.append(str(error)))
            def record_request(request):
                candidate=request.url.removeprefix('blob:')
                if candidate.startswith(('http://','https://')) and urlsplit(candidate).netloc != urlsplit(base).netloc:
                    external.append(request.url)
            page.on('request',record_request)
            def open_screen(direction,screen,mode='prototype',tag='capture'):
                page.goto(url+f'?case={tag}-{direction}-{screen}-{mode}#direction={direction}&screen={screen}&mode={mode}',wait_until='load')
                page.evaluate('document.fonts.ready')
                expect(page.locator('#app-heading')).to_be_visible()
                assert page.evaluate('document.fonts.check("16px NodeUI") && document.fonts.check("16px NodeRounded")')
                if screen=='share':page.wait_for_function('document.querySelector("#share-preview")?.dataset.ready === "true"')
            def no_overflow(label):
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),label
                assert page.locator('#app').evaluate('(el)=>el.scrollWidth <= el.clientWidth'),label+' app'
            for direction in DIRECTIONS:
                for screen in SCREENS:
                    open_screen(direction,screen)
                    for width in [320,390,768,1280]:
                        page.set_viewport_size({'width':width,'height':844});no_overflow(direction+' '+screen+' '+str(width))
                    page.set_viewport_size({'width':390,'height':844})
                    name=f'{direction}-{screen}.png';page.locator('#device').screenshot(path=str(OUT/name));result['captures'].append(name)
                    page.get_by_role('button',name='線框',exact=True).click()
                    expect(page.locator('#app')).to_have_class('app-shell wireframe')
                    if screen=='share':page.wait_for_function('document.querySelector("#share-preview")?.dataset.ready === "true"')
                    name=f'{direction}-{screen}-wireframe.png';page.locator('#device').screenshot(path=str(OUT/name));result['captures'].append(name)
                page.get_by_role('button',name='情緒版',exact=True).click();expect(page.locator('#moodboard')).to_be_visible()
                name=f'{direction}-moodboard.png';page.locator('#moodboard').screenshot(path=str(OUT/name));result['captures'].append(name)
                result['checks'].append(direction+': all six screens, six wireframes, moodboard; no overflow at 320/390/768/1280')
            for direction in DIRECTIONS:
                open_screen(direction,'home',tag='workflow')
                page.locator('[data-action="greet"]').click();expect(page.locator('.speech')).to_contain_text('不用走很遠')
                page.locator('[data-action="quiet"]').click();expect(page.locator('[data-action="quiet"]')).to_have_attribute('aria-pressed','true')
                page.locator('.bottom-nav [data-action="map"]').click()
                lens=page.locator('#time-lens');lens.focus();page.keyboard.press('Home')
                expect(page.locator('#budget-value')).to_have_text('15');expect(page.locator('.candidate-count')).to_contain_text('先留給原定行程')
                page.locator('#time-lens').focus();page.keyboard.press('End')
                expect(page.locator('#budget-value')).to_have_text('90');expect(page.locator('.candidate-count')).to_contain_text('3 個')
                page.locator('.review-options summary').click();page.locator('#scenario-picker').select_option('offline')
                expect(page.locator('.candidate-count')).to_contain_text('暫不推薦')
                page.locator('[data-action="select-place"][data-place="park"]').click()
                expect(page.locator('[data-action="start-journey"]')).to_be_disabled()
                page.locator('#scenario-picker').select_option('ready')
                page.locator('#gentle-task').check();page.locator('[data-action="save-place"]').click()
                expect(page.locator('[data-action="save-place"]')).to_contain_text('已收藏')
                page.locator('[data-action="start-journey"]').click();expect(page.locator('#leave-time')).to_have_text('12:15')
                page.locator('#scenario-picker').select_option('delay');expect(page.locator('#leave-time')).to_have_text('12:05')
                page.locator('#scenario-picker').select_option('offline');expect(page.locator('#leave-time')).to_have_text('— —')
                expect(page.locator('.journey-companion')).to_have_count(0)
                page.locator('#scenario-picker').select_option('ready')
                page.locator('[data-action="finish-open"]').click();expect(page.locator('#finish-dialog')).to_be_visible()
                page.locator('[data-action="finish-cancel"]').click();expect(page.locator('#finish-dialog')).not_to_be_visible()
                expect(page.locator('[data-action="finish-open"]')).to_be_focused()
                page.locator('[data-action="finish-open"]').click();page.locator('[data-action="finish-confirm"]').click()
                page.locator('[data-action="passport"]').first.click();page.locator('[data-action="filter-collected"]').click()
                expect(page.locator('[data-action="stamp-story"]')).to_have_count(2)
                page.locator('[data-action="filter-all"]').click();page.locator('[data-action="stamp-story"][data-place="atelier"]').click()
                expect(page.locator('.stamp-story')).to_contain_text('不會因為點一下就解鎖')
                page.locator('[data-action="share"]').click();page.wait_for_function('document.querySelector("#share-preview")?.dataset.ready === "true"')
                meta=json.loads(page.locator('#share-preview').get_attribute('data-privacy'))
                assert not meta['containsPrivateOrigin'] and not meta['containsDeadline'] and not meta['containsLivePosition'] and not meta['publicNodeNames']
                assert '設計示意・非實際探索紀錄' in meta['phrases'] and not any('13:00' in t or '12:15' in t for t in meta['phrases'])
                with page.expect_download() as download:
                    page.locator('[data-action="download-share"]').click()
                target=OUT/f'{direction}-share-export.png';download.value.save_as(str(target))
                raw=target.read_bytes();assert raw[:8]==b'\x89PNG\r\n\x1a\n' and struct.unpack('>II',raw[16:24])==(1080,1920)
                page.locator('#share-route').check();page.wait_for_function('JSON.parse(document.querySelector("#share-preview").dataset.privacy||"{}").publicNodeNames === true')
                page.go_back();expect(page.locator('#screen-picker')).to_have_value('passport')
                result['checks'].append(direction+': greeting/quiet; keyboard Time Lens; offline blocks start; task/save; Journey alert; modal focus; simulated collection; privacy defaults; 1080x1920 PNG; browser back')
            page.emulate_media(reduced_motion='reduce');open_screen('pocket','home',tag='reduced')
            page.locator('[data-action="greet"]').click()
            assert page.locator('.companion-tap').evaluate('(el)=>getComputedStyle(el).animationName')=='none'
            page.locator('[data-action="quiet"]').focus();page.keyboard.press('Enter')
            expect(page.locator('[data-action="quiet"]')).to_have_attribute('aria-pressed','true')
            result['checks'].append('Reduced Motion eliminates greeting animation; keyboard Enter activates visible control')
            # Computed text enlargement exercises fixed-pixel labels too; not browser zoom certification.
            open_screen('garden','journey',tag='text-scale')
            page.locator('#app').evaluate('''(root)=>{const items=[...root.querySelectorAll('*')].filter(el=>!el.closest('svg'));const sizes=items.map(el=>parseFloat(getComputedStyle(el).fontSize));items.forEach((el,i)=>el.style.fontSize=(sizes[i]*2)+'px')}''')
            no_overflow('200% computed text enlargement')
            result['checks'].append('Journey text enlarged to 200% of computed sizes without horizontal overflow; not full browser zoom or screen-reader certification')
            for direction in DIRECTIONS:
                open_screen(direction,'home',tag='desktop');page.set_viewport_size({'width':1280,'height':1000})
                page.screenshot(path=str(OUT/f'{direction}-desktop-review.png'),full_page=True)
            page.goto(base+'/docs/prototypes/v2/overview.html',wait_until='load')
            expect(page.locator('.grid figure')).to_have_count(36)
            for width in [320,1280]:
                page.set_viewport_size({'width':width,'height':900})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            result['checks'].append('Review gallery contains all 18 prototype and 18 wireframe figures; no overflow at 320/1280')
            assert not errors,errors
            assert not external,external
            result['checks'].append('No page JavaScript errors; all application/font assets loaded locally; original illustrations, no external app requests')
            result['status']='Passed';result['browser_version']=browser.version
            browser.close()
    finally:
        server.shutdown();server.server_close();thread.join(timeout=5)
        result['page_errors']=errors;result['external_requests']=external
        (ROOT/'docs/design-v2').mkdir(exist_ok=True)
        (ROOT/'docs/design-v2/validation-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(result,ensure_ascii=False))

if __name__=='__main__':main()
