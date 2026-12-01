"""Phone-size checks against the local planning server and the real OCR adapter."""
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from io import BytesIO
import os
import sys
from PIL import Image, ImageFont, ImageDraw
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[3]
OUT=Path(os.getenv('NODE_CAPTURE_DIR', '/tmp/node-real-places'))
OUT.mkdir(parents=True,exist_ok=True)
sys.path.insert(0,str(ROOT/'services/planning'))
from server import Handler

img=Image.new('RGB',(1000,280),'white')
font=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',45,index=3)
ImageDraw.Draw(img).multiline_text((24,24),'地方展覽 Exhibition\n2026年12月3日 10:00–11:30',font=font,fill='black',spacing=20)
file=BytesIO()
img.save(file,format='PNG')

class Quiet(Handler):
    local_ocr=True

    def log_message(self,*_):
        pass

    def do_GET(self):
        if self.path.startswith('/api/corridor-evidence'):
            return self.send_json({'transit':{'status':'needs-credentials'},'weather':{'status':'unavailable'},
                                   'walks':[],'planning':{'source':'unavailable','complete':False,'edges':[],'places':[]}})
        super().do_GET()

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT))) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    origin=f'http://127.0.0.1:{server.server_port}'
    base=origin+'/apps/web/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
        context=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page=context.new_page()
        page.set_default_timeout(10000)
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        def go(route):
            page.goto(base+'#'+route)
            expect(page.locator('.node-section-head')).to_be_visible()
        def click(label):
            page.get_by_role('button',name=label,exact=True).click()
        def snap(name):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.screenshot(path=OUT/(name+'.png'),full_page=True)

        page.goto(base+'#map')
        click('開啟實際地理地圖')
        expect(page.get_by_label('查看站點').locator('option')).to_have_count(12)
        click('資料與費率')
        expect(page.get_by_role('dialog',name='路廊資料與交通費率')).to_be_visible()
        expect(page.locator('.corridor-fare-status p')).to_have_count(2)
        expect(page.locator('.corridor-fare-rates dt')).to_have_count(3)
        page.get_by_role('dialog',name='路廊資料與交通費率').screenshot(path=OUT/'01-corridor-fare-sheet.png')
        page.keyboard.press('Escape')
        expect(page.get_by_role('button',name='資料與費率')).to_be_focused()
        click('開啟地圖')
        expect(page.get_by_role('dialog',name='地理地圖')).to_be_visible()
        expect(page.locator('.node-geo-tile').first).to_be_visible()
        board=page.locator('.node-map-viewport')
        tiles=page.locator('.node-geo-tile').count()
        assert 1<=tiles<=9
        click('放大')
        expect(page.locator('.node-geo-tile').first).to_have_attribute('data-tile',__import__('re').compile(r'^11/'))
        board.press('ArrowRight')
        click('回到路廊')
        expect(page.locator(".node-map-boundary polygon").first).to_be_attached()
        client=context.new_cdp_session(page)
        client.send('Browser.setPermission',{'permission':{'name':'geolocation'},'setting':'denied','origin':origin})
        click('顯示我的位置')
        expect(page.get_by_text('無法定位，可繼續手動選站。')).to_be_visible()
        page.screenshot(path=OUT/'01-corridor-map-sheet.png')
        client.detach()
        click('關閉')
        expect(page.get_by_role('button',name='開啟地圖')).to_be_focused()
        page.get_by_label('查看站點').select_option('yingge')
        expect(page.get_by_text('856 公尺',exact=True)).to_be_visible()
        expect(page.get_by_text('約 12 分',exact=True)).to_be_visible()
        expect(page.get_by_text('假日 09:30–18:00',exact=True)).to_be_visible()
        expect(page.get_by_text('每月第一個星期一及公告休館日另計',exact=True)).to_be_visible()
        page.locator('.corridor-facts').screenshot(path=OUT/'01-corridor-facts.png')
        page.get_by_label('步行距離上限').select_option('500')
        expect(page.get_by_text('目前沒有已核對的符合項目')).to_be_visible()
        page.get_by_label('步行距離上限').select_option('1000')
        click('收藏地方')
        expect(page.get_by_role('heading',name='地方已收藏')).to_be_visible()
        page.get_by_label('步行距離上限').select_option('')
        page.evaluate('scrollTo(0, 0)')
        snap('01-corridor')
        page.screenshot(path=OUT/'01-corridor-phone.png')
        page.locator('.corridor-routes').scroll_into_view_if_needed()
        page.screenshot(path=OUT/'01-corridor-route.png')
        page.get_by_role('button',name='站 山佳車站',exact=True).click()
        expect(page.get_by_label('查看站點')).to_have_value('shanjia')
        page.get_by_label('查看站點').select_option('yingge')
        page.locator('.corridor-links').screenshot(path=OUT/'01-corridor-place-actions.png')
        click('在車窗模式閱讀')
        expect(page.get_by_role('heading',name='新北市立鶯歌陶瓷博物館')).to_be_visible()
        page.get_by_label('導覽版本').select_option('90')
        page.get_by_label('手動設定尚可閱讀時間').select_option('15')
        expect(page.get_by_role('button',name='朗讀故事')).to_be_disabled()
        page.get_by_label('手動設定尚可閱讀時間').select_option('60')
        expect(page.get_by_role('button',name='朗讀故事')).to_be_enabled()
        snap('02-guide')

        go('local-calendar-import')
        page.locator('[name=image]').set_input_files({'name':'poster.png','mimeType':'image/png','buffer':file.getvalue()})
        click('嘗試本地 OCR')
        expect(page.get_by_text('辨識平均可信度',exact=False)).to_be_visible(timeout=20000)
        assert '10:00' in page.get_by_label('OCR 或手動抄錄').input_value()
        click('從文字建立待核對草稿')
        expect(page.get_by_label('匯入這筆')).not_to_be_checked()
        expect(page.get_by_label('開始日期')).to_have_value('2026-12-03')
        snap('03-ocr')
        assert page.evaluate("JSON.parse(localStorage.getItem('node.local.v2')).events.length")==0

        go('core-stats')
        expect(page.get_by_text('探索時長：缺少可信停留資料')).to_be_visible()
        page.get_by_label('回顧範圍').select_option('year')
        snap('04-stats')

        go('local-community')
        expect(page.get_by_role('link',name='台灣血液基金會官方活動資訊')).to_be_visible()
        go('local-announcement')
        page.get_by_label('公告名稱').fill('地方草稿測試')
        page.get_by_label('公告原文').fill('待補來源並以本機保存。')
        click('儲存公告草稿')
        expect(page.get_by_text('未核對・僅本人可見')).to_be_visible()
        snap('05-private-draft')
        go('core-install')
        page.wait_for_function('navigator.serviceWorker.controller !== null',timeout=20000)
        context.set_offline(True)
        page.reload()
        page.wait_for_function('!navigator.onLine',timeout=7000)
        expect(page.get_by_text('現在沒有網路連線。')).to_be_visible()
        go('local-culture')
        expect(page.get_by_role('heading',name='鶯歌 · 陶器的街區')).to_be_visible()
        assert not errors,errors
        browser.close()
    server.shutdown()
print('Real-place browser verification passed')
