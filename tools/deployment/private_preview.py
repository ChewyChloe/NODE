"""Stage and serve a versioned NODE release beneath a trusted HTTPS preview portal."""
import argparse
import json
import re
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
RELEASES = Path('/workspace/node-private-previews')


def stage(version):
    RELEASES.mkdir(exist_ok=True)
    release = RELEASES / version
    if release.exists():
        raise SystemExit('Release already exists. Use serve to start an existing release.')
    with TemporaryDirectory(dir=RELEASES) as temp:
        base = Path(temp) / version
        web = base / 'apps/web'
        web.mkdir(parents=True)
        src = ROOT / 'apps/web'
        for name in ('src', 'assets'):
            shutil.copytree(src / name, web / name)
        for name in ('index.html', 'manifest.webmanifest', 'sw.js'):
            shutil.copyfile(src / name, web / name)
        for css in src.glob('*.css'):
            shutil.copyfile(css, web / css.name)
        worker = web / 'sw.js'
        worker.write_text(re.sub(r'const VERSION="[^"]+"', f'const VERSION="node-shell-{version}"',
                                 worker.read_text(), count=1))
        planning = base / 'services/planning'
        planning.mkdir(parents=True)
        original = ROOT / 'services/planning'
        for script in original.glob('*.py'):
            if not script.name.startswith('test_'):
                shutil.copyfile(script, planning / script.name)
        shutil.copytree(original / 'data', planning / 'data')
        (base / 'preview-release.json').write_text(json.dumps({'version': version})+'\n')
        base.rename(release)
    print(release)


def main():
    import os
    import sys

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('stage', 'serve'))
    parser.add_argument('version')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=3311)
    args = parser.parse_args()
    if not re.fullmatch(r'[a-z0-9][a-z0-9.-]{0,63}', args.version):
        parser.error('invalid release ID')
    if args.action == 'stage':
        return stage(args.version)
    script = RELEASES / args.version / 'services/planning/server.py'
    if not script.is_file():
        parser.error('release does not exist')
    os.execv(sys.executable, [sys.executable, str(script), '--host', args.host, '--port', str(args.port)])


if __name__ == '__main__':
    main()
