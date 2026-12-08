"""Mobile integration of the local workspace without account or transport credentials."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from threading import Thread
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(os.getenv('NODE_CAPTURE_DIR', '/tmp/node-smart-ui'))
OUT.mkdir(parents=True, exist_ok=True)

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=str(ROOT))) as server:
    Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/apps/web/'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
        context = browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page = context.new_page()
        page.set_default_timeout(6500)
        errors = []
        page.on('pageerror',lambda error:errors.append(str(error)))
        def go(route):
            page.goto(base+'#'+route)
            expect(page.locator('.node-section-head')).to_be_visible()
        def click(label):
            page.get_by_role('button',name=label,exact=True).click()
        def screenshot(name):
            page.evaluate('document.fonts.ready')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.screenshot(path=OUT/(name+'.png'),full_page=True)

        go('local-calendar-import')
        source = b'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:node-course\r\nDTSTART:20261203T020000Z\r\nDTEND:20261203T040000Z\r\nSUMMARY:Schedule test\r\nLOCATION:NCU\r\nRRULE:FREQ=WEEKLY;COUNT=2\r\nEND:VEVENT\r\nEND:VCALENDAR'
        upload={'name':'test.ics','mimeType':'text/calendar','buffer':source}
        page.locator('[name=ics]').set_input_files(upload)
        expect(page.get_by_label('結束時間',exact=True)).to_have_value('12:00')
        page.get_by_label('行程名稱',exact=True).fill('課表核對測試')
        screenshot('01-ics-review')
        click('確認匯入已選行程')
        expect(page.get_by_text('行事曆匯入完成')).to_be_visible()
        page.locator('[name=ics]').set_input_files(upload)
        expect(page.get_by_text('重複，匯入時略過',exact=False)).to_be_visible()
        page.locator('[name=image]').set_input_files(ROOT/'apps/web/assets/icon-192.png')
        expect(page.get_by_alt_text('待核對的課表原圖預覽')).to_be_visible()
        page.evaluate("delete window.TextDetector")
        click('嘗試本地 OCR')
        expect(page.get_by_text('此瀏覽器無可信本地 OCR 結果',exact=False)).to_be_visible()
        assert page.evaluate("JSON.parse(localStorage.getItem('node.local.v2')).events.length")==1
        screenshot('02-image-review')

        go('core-recommend')
        expect(page.get_by_text('暫無可行探索')).to_be_visible()
        click('使用示意路線範圍')
        slider=page.get_by_role('slider',name='探索陌生程度')
        slider.press('Home')
        expect(page.locator('.core-results h3').first).to_contain_text('陶瓷博物館')
        slider.press('End')
        expect(page.locator('.core-results h3').first).to_contain_text('陶藝街區')
        click('從可行方案隨機挑選')
        expect(page.locator('.core-results h3').first).to_contain_text('陶瓷博物館')
        page.get_by_role('button',name='暫時略過',exact=True).first.click()
        expect(page.locator('.core-results h3').first).to_contain_text('陶藝街區')
        screenshot('03-recommendation')

        go('core-reminders')
        expect(page.get_by_text('行事曆抵達期限：課表核對測試',exact=True).first).to_be_visible()
        screenshot('04-reminders')
        go('local-announcement')
        page.get_by_label('公告名稱').fill('測試店家公告')
        page.get_by_label('公告原文').fill('由使用者貼上的測試內容')
        click('儲存公告草稿')
        click('確認已核對原文')
        expect(page.get_by_text('已由本人核對・僅供本機參考')).to_be_visible()
        screenshot('05-announcement')
        go('local-activities')
        expect(page.get_by_label('活動分類')).to_be_visible()
        page.get_by_label('費用').select_option('免費')
        expect(page.get_by_text('目前沒有可列出的活動')).to_be_visible()
        screenshot('06-activity')

        go('core-atlas')
        click('保存個人註記')
        expect(page.get_by_text('自述，不作為徽章證據',exact=False)).to_be_visible()
        screenshot('07-atlas')
        go('core-group')
        for name in ['甲','乙']:
            page.get_by_label('暱稱').fill(name)
            page.get_by_label('出發地').fill('臺北')
            page.get_by_label('目的地').fill('鶯歌')
            click('新增參與者')
        for name in ['甲','乙']:
            page.get_by_label(name+' 估計移動分鐘').fill('20')
        click('加入集合點比較')
        click('保存本機投票')
        expect(page.get_by_text('1 票',exact=False)).to_be_visible()
        screenshot('08-group')

        go('core-install')
        page.wait_for_function('navigator.serviceWorker.controller !== null',timeout=20000)
        context.set_offline(True)
        page.reload()
        expect(page.get_by_text('現在沒有網路連線。')).to_be_visible()
        go('local-passport')
        expect(page.get_by_role('heading',name='印章與紀念章')).to_be_visible()
        screenshot('09-offline')
        context.set_offline(False)
        expect(page.get_by_text('現在沒有網路連線。')).to_have_count(0)
        assert not errors,errors
        browser.close()
    server.shutdown()
print('Smart workspace mobile checks passed')
