"""Package the source PNGs and the reference interface into one offline HTML file."""

import base64
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent


def bundle():
    template = (HERE / 'index.html').read_text(encoding='utf-8')
    css = (HERE / 'reference.css').read_text(encoding='utf-8')
    js = (HERE / 'reference.js').read_text(encoding='utf-8')

    def embed(match):
        path = HERE / match[0]
        png = base64.b64encode(path.read_bytes()).decode('ascii')
        return f'data:image/png;base64,{png}'

    js, count = re.subn(r'\.\./pic/[A-F0-9-]+\.png', embed, js)
    assert count == 4, f'Expected four original references, found {count}'
    assert '</script' not in js.lower()
    assert '<link rel="stylesheet" href="reference.css">' in template
    assert '<script src="reference.js" defer></script>' in template
    html = template.replace('<link rel="stylesheet" href="reference.css">', '<style>\n' + css + '\n</style>')
    html = html.replace('    <script src="reference.js" defer></script>\n', '')
    html = html.replace('</body>', '<script>\n' + js + '\n</script>\n</body>')
    (HERE / 'mobile-preview.html').write_text(html, encoding='utf-8')


if __name__ == '__main__':
    bundle()
