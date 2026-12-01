"""Exercise the local synthetic design prototype using existing Playwright/Chromium."""
from pathlib import Path
import json
import subprocess
import socket
import time
import urllib.request
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]

def main():
    # Bind one ephemeral port, release it, then verify our HTTP server starts.
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        port = s.getsockname()[1]
    server = subprocess.Popen(['python3','-m','http.server',str(port),'--bind','127.0.0.1'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    url = f'http://127.0.0.1:{port}/docs/prototypes/directions.html'
    result = {'scope':'synthetic low-fidelity prototype only','status':'Failed','checks':[],'limitations':['Not an application/API/transit-engine validation','No physical touch device, screen reader, real low-end device or production performance test']}
    try:
        for _ in range(50):
            if server.poll() is not None:
                raise RuntimeError('HTTP server exited')
            try:
                with urllib.request.urlopen(url,timeout=1) as response:
                    assert response.status == 200
                break
            except OSError:
                time.sleep(.1)
        else:
            raise RuntimeError('HTTP readiness failed')
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
            page = browser.new_page(viewport={'width':1280,'height':900})
            errors=[]
            external=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.on('request',lambda req:external.append(req.url) if not req.url.startswith(f'http://127.0.0.1:{port}/') else None)
            page.goto(url,wait_until='load')
            expect(page.get_by_role('heading',level=1)).to_contain_text('同一段通勤')
            page.locator('[data-city="1"]').click()
            expect(page.locator('#city-name')).to_have_text('橋邊的地方展間')
            expect(page.locator('#city-status')).to_contain_text('不足')
            page.locator('#lens').focus()
            page.keyboard.press('End')
            expect(page.locator('#budget')).to_have_text('90')
            expect(page.locator('#city-status')).to_contain_text('可容納')
            result['checks'].append('A: select node and keyboard-adjust synthetic budget')
            page.locator('[data-stop="2"]').click()
            expect(page.locator('#window-title')).to_have_text('下一站，山口。')
            page.get_by_role('button',name='模擬交通提醒').click()
            expect(page.locator('#alert')).to_contain_text('故事已中斷')
            result['checks'].append('B: switch story chapter and show synthetic priority alert')
            page.locator('[data-page="1"]').click()
            expect(page.locator('#stamp-name')).to_have_text('橋邊')
            expect(page.locator('[data-page="1"]')).to_have_attribute('aria-pressed','true')
            result['checks'].append('C: switch collection index and synchronize selected state')
            for width in [320,390,768,1280,1600]:
                page.set_viewport_size({'width':width,'height':900})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'overflow at {width}'
                for control in page.locator('button,input,a').all():
                    if control.is_visible():
                        box=control.bounding_box()
                        assert box and box['height']>=43.5, f'touch target height at {width}'
            result['checks'].append('No horizontal overflow and >=44px control heights at 320/390/768/1280/1600')
            page.emulate_media(reduced_motion='reduce')
            assert page.evaluate('matchMedia("(prefers-reduced-motion: reduce)").matches')
            assert page.locator('#city-name').evaluate('(el)=>getComputedStyle(el).transitionDuration')=='0s'
            page.locator('[data-page="0"]').focus()
            page.keyboard.press('Enter')
            expect(page.locator('#stamp-name')).to_have_text('紙巷')
            assert page.locator('[data-page="0"]').evaluate('(el)=>el.matches(":focus-visible")')
            result['checks'].append('Reduced motion applied; keyboard Enter activates visible focus control')
            page.set_viewport_size({'width':1280,'height':900})
            page.screenshot(path=str(ROOT/'docs/prototypes/desktop.png'),full_page=True)
            page.set_viewport_size({'width':390,'height':844})
            page.screenshot(path=str(ROOT/'docs/prototypes/mobile.png'),full_page=True)
            page.goto(f'http://127.0.0.1:{port}/docs/prototypes/city-switchboard.html',wait_until='load')
            page.locator('[data-place="1"]').click()
            expect(page.locator('#selected-name')).to_have_text('橋邊的地方展間')
            expect(page.locator('#feasibility')).to_contain_text('不足')
            page.locator('#city-budget').focus()
            page.keyboard.press('End')
            expect(page.locator('#city-budget-value')).to_have_text('90')
            expect(page.locator('#feasibility')).to_contain_text('可容納')
            page.get_by_role('button',name='查看模擬連接').click()
            expect(page.locator('#route-details')).to_be_visible()
            expect(page.locator('#route-copy')).to_contain_text('橋邊')
            page.get_by_role('button',name='模擬資料中斷').click()
            expect(page.locator('#priority-alert')).to_be_visible()
            expect(page.locator('#feasibility')).to_contain_text('未知')
            page.locator('[data-place="2"]').click()
            expect(page.locator('#feasibility')).to_contain_text('未知')
            page.get_by_role('button',name='恢復模擬資料').click()
            expect(page.locator('#priority-alert')).to_be_hidden()
            result['checks'].append('Selected A: synchronized node/budget/route details; outage stays unknown while switching nodes; explicit recovery')
            for width in [320,390,768,1280,1600]:
                page.set_viewport_size({'width':width,'height':900})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), f'A overflow at {width}'
            page.set_viewport_size({'width':1280,'height':900})
            page.screenshot(path=str(ROOT/'docs/prototypes/city-desktop.png'),full_page=True)
            page.set_viewport_size({'width':390,'height':844})
            page.screenshot(path=str(ROOT/'docs/prototypes/city-mobile.png'),full_page=True)
            result['checks'].append('Selected A: no overflow at five widths; desktop/mobile captures; Reduced Motion active')
            assert not errors, errors
            assert not external, external
            result['checks'].append('No page JavaScript errors or external network requests; screenshots captured')
            result['status']='Passed'
            result['browser_version']=browser.version
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=5)
        (ROOT/'docs/validation-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(result,ensure_ascii=False))

if __name__ == '__main__':
    main()
