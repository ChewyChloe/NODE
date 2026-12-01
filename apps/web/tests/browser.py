"""Start a bounded local HTTP server to verify the five Web App routes."""
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(os.getenv('NODE_CAPTURE_DIR', '/tmp/node-web-captures'))
OUT.mkdir(parents=True, exist_ok=True)

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/apps/web/'
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
            context = browser.new_context(viewport={'width':390,'height':844},has_touch=True)
            page = context.new_page()
            errors, failures = [], []
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('response',lambda res:failures.append(res.url) if res.status>=400 else None)
            for route in ('home','map','explore','passport','user'):
                page.goto(url+'#'+route)
                expect(page.locator('nav [aria-current]')).to_have_attribute('href','#'+route)
                for width in (320,390,430,1280):
                    page.set_viewport_size({'width':width,'height':844})
                    assert page.evaluate('document.documentElement.scrollWidth===innerWidth && app.scrollWidth===app.clientWidth'), (route,width)
                page.set_viewport_size({'width':390,'height':844})
                page.evaluate('document.fonts.ready')
                page.screenshot(path=str(OUT/f'{route}.png'),full_page=True)
            page.goto(url+'#home')
            page.get_by_role('button',name='去看看').tap()
            expect(page.locator('.map-info h2')).to_have_text('鶯歌')
            page.locator('#search').fill('不存在')
            expect(page.locator('#results')).to_contain_text('沒有符合的站點或活動')
            page.locator('#search').fill('山佳')
            page.locator('#results button').tap()
            expect(page.locator('.map-info h2')).to_have_text('山佳')
            expect(page.locator('.mini-pills')).to_have_text('時間待確認')
            page.get_by_role('button',name='收藏站點').tap()
            page.locator('nav a[href="#user"]').tap()
            page.reload()
            expect(page.locator('.saved-item')).to_have_text('山佳')
            page.get_by_role('button',name='清除收藏').tap()
            expect(page.locator('.profile-page')).to_contain_text('收藏的站點會顯示在這裡')
            page.locator('nav a[href="#explore"]').tap()
            page.get_by_role('button',name='市集',exact=True).tap()
            page.get_by_role('button',name='鶯歌週末市集').tap()
            expect(page.locator('dialog')).to_be_visible()
            page.keyboard.press('Escape')
            expect(page.locator('dialog')).not_to_be_visible()
            page.locator('nav a[href="#passport"]').tap()
            page.locator('.stamp.locked').first.tap()
            expect(page.locator('dialog')).to_contain_text('尚未解鎖')
            page.keyboard.press('Escape')
            context.set_offline(True)
            expect(page.get_by_role('status').filter(has_text='目前離線')).to_be_visible()
            assert not errors and not failures, (errors,failures)
            context.close()
            error_context = browser.new_context()
            error = error_context.new_page()
            error.route('**/fixtures.js',lambda route:route.abort())
            error.goto(url)
            expect(error.get_by_role('alert')).to_contain_text('無法載入資料')
            expect(error.get_by_role('button',name='重新載入')).to_be_visible()
            browser.close()
            print('Passed: five routes, 320/390/430/1280px, search, save/persistence/clear, category, dialog, offline and failed loading.')
    finally:
        server.shutdown()
