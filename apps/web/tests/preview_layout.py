"""Check icon placement in the offline preview served from the repository root."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[3]


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_slots(page, slots, icon, center_x=True, center_y=True):
    entries = page.locator(slots)
    assert entries.count(), slots
    for slot in entries.all():
        inner = slot.locator(icon).first
        outer, item = slot.bounding_box(), inner.bounding_box()
        assert outer and item, (slots, icon)
        for axis, size, centered in [('x','width',center_x),('y','height',center_y)]:
            assert outer[axis] <= item[axis] + 1, (slots, axis, outer, item)
            assert item[axis] + item[size] <= outer[axis] + outer[size] + 1, (slots, axis, outer, item)
            if centered:
                assert abs(outer[axis] + outer[size]/2 - item[axis] - item[size]/2) < 1.5, (slots, axis, outer, item)


with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root))) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
            page = browser.new_page(has_touch=True)
            errors = []
            page.on('pageerror',lambda error: errors.append(str(error)))
            page.route('**/*',lambda request:request.continue_() if request.request.is_navigation_request() else request.abort())
            url = f'http://127.0.0.1:{server.server_port}/docs/phase2/mobile-preview.html'
            for width in (320,390,430,469):
                page.set_viewport_size({'width':width,'height':844})
                page.goto(url+'?layout='+str(width))
                expect(page.locator('.plan-field')).to_have_count(9)
                check_slots(page,'.plan-field-control','.plan-field-icon',center_x=False)
                check_slots(page,'.plan-field-icon','img')
                check_slots(page,'nav a','.icon',center_y=False)
                page.get_by_role('button',name='執行示意驗證',exact=False).tap()
                page.get_by_role('button',name='探索路線詳情',exact=True).tap()
                expect(page.locator('.plan-step')).to_have_count(9)
                check_slots(page,'.plan-step summary','.plan-step-icon',center_x=False)
                check_slots(page,'.plan-step-icon','img')
                check_slots(page,'.plan-route-note','.plan-note-art',center_x=False)
                visit = page.locator('.plan-step[data-mode="visit"]')
                copy = visit.locator('.plan-step-copy').bounding_box()
                art = visit.locator('.plan-step-visit-art').bounding_box()
                assert copy['x'] + copy['width'] < art['x'], (width,copy,art)
                page.get_by_role('link',name='護照').tap()
                expect(page.locator('.badge')).to_have_count(4)
                check_slots(page,'.badge:not(.badge-3)','img')
                check_slots(page,'.stamp:not(.locked)','img',center_y=False)
                check_slots(page,'.stats .stat-icon','svg')
                pin = page.locator('[data-action="stat-pin"] svg')
                assert pin.evaluate('''svg => {
                    const path = svg.querySelector('path');
                    const {x,y,width,height} = path.getBBox();
                    const halfStroke = parseFloat(getComputedStyle(path).strokeWidth) / 2;
                    const box = svg.viewBox.baseVal;
                    return x-halfStroke >= box.x && y-halfStroke >= box.y &&
                        x+width+halfStroke <= box.x+box.width &&
                        y+height+halfStroke <= box.y+box.height;
                }'''), (width, 'passport pin stroke clipped by SVG viewBox')
                assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
            assert not errors, errors
            browser.close()
            print('Passed: 320/390/430/469px icon centering, containment, and non-overlapping visit art.')
    finally:
        server.shutdown()
