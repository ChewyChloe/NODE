"""Exercise provisional core behavior without treating the screens as approved."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[3]

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
        page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        page.set_default_timeout(7000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        base = f'http://127.0.0.1:{server.server_port}/apps/web/'
        def visit(route):
            page.goto(base+'#'+route)
            expect(page.get_by_role('heading',name='準備上車') if route=='core-window' else page.get_by_text('功能測試介面・正式設計待提供')).to_be_visible()
        def click(name):
            page.get_by_role('button',name=name,exact=True).click()

        visit('core-lens')
        expect(page.get_by_text('可探索時間待確認')).to_be_visible()
        expect(page.get_by_text('預計抵達',exact=False)).to_have_count(0)
        click('示意路線範圍')
        expect(page.locator('.core-choice')).to_have_count(2)
        page.locator('.core-choice').last.click()
        expect(page.locator('.core-choice').last).to_have_attribute('aria-pressed','true')
        page.get_by_role('slider',name='轉乘多留時間').press('ArrowRight')
        expect(page.get_by_role('slider',name='轉乘多留時間')).to_have_attribute('aria-valuetext','6 分')
        click('看探索路線')
        click('試用行程守護')
        click('模擬經過 10 分鐘')
        expect(page.get_by_text('不使用背景定位',exact=False)).to_be_visible()
        visit('core-window')
        click('上車')
        expect(page.get_by_role('heading',name='臺北車站')).to_be_visible()
        click('下一站')
        expect(page.get_by_role('heading',name='萬華車站')).to_be_visible()
        click('🔈 安靜')
        expect(page.get_by_role('button',name='🔇 安靜中')).to_be_visible()
        click('收藏地方')
        expect(page.get_by_text('地方已收藏')).to_be_visible()
        click('下車')
        expect(page.get_by_role('heading',name='已下車')).to_be_visible()
        visit('core-camera')
        page.locator('[name=image]').set_input_files(ROOT/'apps/web/assets/town.png')
        expect(page.get_by_alt_text('編輯後的照片')).to_be_visible()
        click('旋轉 90 度')
        page.get_by_role('slider',name='置中裁切').press('ArrowRight')
        page.get_by_role('textbox',name='照片日誌').fill('本機流程驗證')
        click('存入照片日誌')
        expect(page.get_by_text('本機流程驗證')).to_be_visible()
        click('製作私人照片卡')
        expect(page.get_by_text('不包含照片、私人行事曆或即時位置。')).to_be_visible()
        page.get_by_role('checkbox',name='同意將所選照片放入公開分享圖片').check()
        expect(page.get_by_text('輸出包含你選取的照片',exact=False)).to_be_visible()
        visit('core-companion')
        click('執行')
        expect(page.get_by_text('請先允許在這一頁讀取本機資料')).to_be_visible()
        page.locator('[name=tool]').select_option('buffer')
        page.locator('[name=minutes]').select_option('15')
        click('執行')
        expect(page.get_by_text('確認這次變更')).to_be_visible()
        click('確認變更')
        assert page.evaluate("JSON.parse(localStorage.getItem('node.local.v2')).profile.buffer") == 15
        visit('core-city')
        expect(page.get_by_text('未解鎖・鶯歌')).to_be_visible()
        assert not errors, errors
        browser.close()
    server.shutdown()
print('Core browser behavior passed')
