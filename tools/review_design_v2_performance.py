"""Local CPU-throttled prototype review; not field Web Vitals or device certification."""
from pathlib import Path
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
import json
from time import perf_counter
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
def main():
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=str(ROOT)))
    worker=Thread(target=server.serve_forever,daemon=True);worker.start()
    samples=[]
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
            for rate in [1,4]:
                for direction in ['pocket','garden','post']:
                    context=browser.new_context(viewport={'width':390,'height':844})
                    page=context.new_page();session=context.new_cdp_session(page)
                    session.send('Emulation.setCPUThrottlingRate',{'rate':rate})
                    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                    for screen in ['home','share']:
                        start=perf_counter()
                        page.goto(f'http://127.0.0.1:{server.server_port}/docs/prototypes/v2/index.html#direction={direction}&screen={screen}',wait_until='load')
                        page.evaluate('document.fonts.ready')
                        if screen=='share':page.wait_for_function('document.querySelector("#share-preview").dataset.ready === "true"')
                        samples.append({'direction':direction,'screen':screen,'cpu_rate':rate,'navigation_fonts_and_optional_canvas_ready_ms':round((perf_counter()-start)*1000),'page_errors':errors.copy()})
                    context.close()
            browser.close()
    finally:
        server.shutdown();server.server_close();worker.join(timeout=5)
    assert all(not s['page_errors'] for s in samples)
    root=ROOT/'docs/prototypes/v2'
    result={'scope':'local headless Chromium, 390x844; CDP 1x/4x CPU only, no network throttle; one sample per case, no statistical benchmark','status':'Measured; no page errors','samples':samples,'source_js_bytes':sum(p.stat().st_size for p in root.glob('*.js')),'font_bytes':sum(p.stat().st_size for p in (root/'assets/fonts').glob('*.ttf')),'limits':['not real low-end hardware','not production LCP/INP/CLS','no memory/battery or prolonged interaction measurement','home cold context, share in same context; not comparable cold load timings']}
    (ROOT/'docs/design-v2/performance-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':main()
