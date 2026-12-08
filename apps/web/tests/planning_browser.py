"""P2 browser smoke against the local planning service (public-source requests)."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('NODE_PLANNING_URL', 'http://127.0.0.1:8080').rstrip('/')
CAPTURE = Path(os.environ.get('NODE_CAPTURE_DIR','/tmp/node-p2-captures'))
CAPTURE.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport={'width':390,'height':844},has_touch=True)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '/apps/web/')
    expect(page.get_by_role('button',name='行程設定')).to_be_visible(timeout=25000)
    expect(page.locator('.conditions')).to_contain_text('待確認')
    page.screenshot(path=str(CAPTURE/'home.png'),full_page=True)
    page.get_by_role('button',name='行程設定').tap()
    expect(page.get_by_label('驗證路廊')).to_have_value('taipei-ncu')
    page.get_by_label('出發時間（臺灣時間）').fill('2026-11-30T10:00')
    page.get_by_label('最晚抵達（臺灣時間）').fill('2026-11-30T08:00')
    page.get_by_role('button',name='計算可行行程').tap()
    expect(page.get_by_role('alert')).to_contain_text('最晚抵達須晚於出發')
    page.get_by_label('最晚抵達（臺灣時間）').fill('2026-11-30T13:00')
    page.screenshot(path=str(CAPTURE/'settings.png'),full_page=True)
    page.get_by_role('button',name='計算可行行程').tap()
    expect(page.get_by_text('交通或時刻資料缺漏／過期')).to_be_visible(timeout=35000)
    assert page.get_by_text('原行程預計抵達').count()==0
    page.screenshot(path=str(CAPTURE/'results-unavailable.png'),full_page=True)
    page.get_by_role('button',name='重新計算').tap()
    expect(page.get_by_role('heading',name='行程重新規劃提示')).to_be_visible()
    expect(page.get_by_text('交通或時刻資料缺漏／過期')).to_be_visible()
    page.locator('nav a[href="#map"]').tap()
    expect(page.get_by_role('img',name='真實座標示意圖',exact=False)).to_be_visible()
    page.get_by_role('button',name='查看真實座標與步行路線').tap()
    page.get_by_role('button',name='鶯歌車站',exact=True).tap()
    expect(page.get_by_text('即時班次待確認')).to_be_visible()
    page.get_by_role('button',name='鶯歌陶瓷博物館',exact=True).tap()
    expect(page.get_by_text('當日臨時營業狀態待確認',exact=False)).to_be_visible()
    page.screenshot(path=str(CAPTURE/'place.png'),full_page=True)
    page.get_by_role('button',name='行程設定',exact=True).tap()
    page.get_by_role('button',name='執行示意驗證',exact=False).tap()
    expect(page.get_by_text('示意行程：以下時刻是測試資料，不是真實班次，不能用來搭車。')).to_be_visible()
    page.get_by_role('button',name='探索路線詳情',exact=True).tap()
    expect(page.get_by_text('示意班次，不能作為出行建議。')).to_be_visible()
    page.screenshot(path=str(CAPTURE/'route-demo.png'),full_page=True)
    assert page.get_by_role('button',name='開始探索').count()==0
    steps = page.locator('.plan-timeline details')
    expect(steps).to_have_count(9)
    steps.nth(3).locator('summary').tap()
    expect(steps.nth(3)).to_have_attribute('open','')
    expect(steps.nth(3)).to_contain_text('45 分鐘')
    steps.nth(3).locator('summary').press('Enter')
    assert steps.nth(3).get_attribute('open') is None
    page.goto(BASE+'/apps/web/#plan-active')
    expect(page.get_by_text('目前沒有已開始的可驗證探索。')).to_be_visible()
    for width in (320,390,430,1280):
        page.set_viewport_size({'width':width,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
    assert not errors,errors
    print('Passed: settings, unknown live result, replan, geographic view, venue, explicit demo route and active guard.')
    browser.close()
