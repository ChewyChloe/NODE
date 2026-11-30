from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import hashlib
import io
import json

from PIL import Image, ImageChops
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[3]
folder = root / 'docs/prototypes/color-node'
names = {
    'home':'F3EC1FB0-8D02-49B2-97B0-40059EAA6255.png',
    'map':'4E6B5871-8F68-4E3A-AA54-44832BFC4EF3.png',
    'explore':'CF313084-4366-4349-9310-7BDF3CEDB0EF.png',
    'passport':'0F3DCF2E-7932-42FC-AF0D-5F8A9629C2EA.png',
}

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(root))) as srv:
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_port}/docs/prototypes/color-node/'
    results = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
            for entry in ('index.html', 'mobile-preview.html'):
                context = browser.new_context(viewport={'width': 941, 'height': 1672}, has_touch=True)
                page = context.new_page()
                errors, requests = [], []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('request', lambda request: requests.append(request.url))
                if entry == 'mobile-preview.html':
                    page.route('**/*', lambda route: route.continue_() if route.request.is_navigation_request() else route.abort())
                for key, name in names.items():
                    page.goto(base + entry + '?screen=' + key + '#' + key)
                    page.evaluate("document.querySelector('.frame').style.setProperty('--preview-width', '941px')")
                    expect(page.locator('nav [aria-current]')).to_have_attribute('href', '#' + key)
                    page.locator('#reference').evaluate('img => img.decode()')
                    assert page.locator('#reference').evaluate('img => [img.naturalWidth,img.naturalHeight]') == [941, 1672]
                    raw = page.locator('.frame').screenshot()
                    with Image.open(io.BytesIO(raw)) as captured, Image.open(folder.parent / 'pic' / name) as source:
                        assert captured.size == source.size == (941, 1672)
                        diff = ImageChops.difference(captured.convert('RGB'), source.convert('RGB'))
                        assert diff.getbbox() is None, (entry, key, diff.getbbox(), diff.getextrema())
                    results.append({'entry': entry, 'screen': key, 'source': name, 'source_sha256':hashlib.sha256((folder.parent / 'pic' / name).read_bytes()).hexdigest(), 'different_pixels': 0, 'compared_pixels': 941 * 1672})
                    for width in (320, 390, 430, 1280):
                        page.set_viewport_size({'width': width, 'height': 844})
                        assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
                    page.set_viewport_size({'width': 941, 'height': 1672})

                page.set_viewport_size({'width': 390, 'height': 844})
                page.goto(base + entry + '#home')
                page.locator('[data-action="map"]').first.tap()
                expect(page.locator('nav [aria-current]')).to_have_attribute('href', '#map')
                page.locator('[data-action="search"]').tap()
                search = page.get_by_role('searchbox')
                expect(search).to_be_focused()
                search.fill('山佳')
                page.locator('#sheet').get_by_role('button', name='山佳', exact=True).tap()
                expect(page.locator('#sheet-title')).to_have_text('山佳')
                page.get_by_role('button', name='收藏這個站點').tap()
                expect(page.get_by_role('button', name='取消收藏')).to_be_visible()
                page.keyboard.press('Escape')
                expect(page.locator('#sheet')).not_to_be_visible()
                expect(page.locator('[data-action="search"]')).to_be_focused()
                page.locator('nav [data-action="profile"]').tap()
                expect(page.locator('#sheet').get_by_role('button', name='山佳', exact=True)).to_be_visible()
                page.get_by_role('button', name='關閉').tap()
                page.locator('[data-action="save:1"]').tap()
                expect(page.locator('[data-action="save:1"]')).to_have_attribute('aria-pressed', 'true')
                page.locator('[data-action="save:1"]').tap()
                expect(page.locator('[data-action="save:1"]')).to_have_attribute('aria-pressed', 'false')
                page.locator('[data-action="filter"]').tap()
                page.locator('#sheet').get_by_role('button', name='公車', exact=True).tap()
                expect(page.locator('#sheet-title')).to_have_text('公車')
                page.get_by_role('button', name='關閉').tap()
                page.locator('nav [data-action="explore"]').tap()
                page.get_by_role('button', name='市集', exact=True).tap()
                page.locator('#sheet').get_by_role('button', name='鶯歌週末市集', exact=True).tap()
                expect(page.locator('#sheet-title')).to_have_text('鶯歌週末市集')
                page.get_by_role('button', name='關閉').tap()
                page.locator('nav [data-action="passport"]').tap()
                page.get_by_role('button', name='未解鎖的印章', exact=True).tap()
                expect(page.locator('#sheet-content')).to_contain_text('尚未解鎖')
                page.get_by_role('button', name='關閉').tap()
                page.go_back()
                expect(page.locator('nav [aria-current]')).to_have_attribute('href', '#explore')
                assert not errors, errors
                if entry == 'mobile-preview.html':
                    assert all(url.split('?')[0] == base + entry for url in requests), requests
                context.close()
            out = {'browser':browser.version,'result':'Passed','pixel_comparison':results,
                   'viewport_widths':[320,390,430,1280],
                   'interactions':['home CTA','five navigation entries','search','save and unsave','transport filter','category and card','locked stamp','close and focus return','browser back'],
                   'offline':'single-file preview tested with all non-navigation requests blocked',
                   'scope':'Default frame at native source size. Dialogs and extra state are interactive. Emulated touch, no physical device.'}
            (folder / 'pixel-results.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
            print(f'Passed: {len(results)} native-size image comparisons at zero differing pixels; mobile sizes, touch, keyboard, search, bookmark, filters, categories, passport and offline file.')
    finally:
        srv.shutdown()
