"""Validate Phase 0 traceability and local deliverables, not product behavior."""
from pathlib import Path
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parents[1]

def main():
    data = json.loads((ROOT / 'docs/requirements.json').read_text())
    master = (ROOT / 'docs/source/product-master.md').read_text()
    checklist = master.split('## 19　完整功能總清單')[1].split('## 20　')[0]
    expected = re.findall(r'^- \[ \] (.+)$', checklist, re.M)
    features = data['features']
    all_items = features + data['subrequirements']
    assert len(features) == 64 and [x['title'] for x in features] == expected
    assert len({x['id'] for x in all_items}) == len(all_items)
    assert len({x['test'] for x in all_items}) == len(all_items)
    backlog = (ROOT / 'BACKLOG.md').read_text()
    requirements = (ROOT / 'REQUIREMENTS.md').read_text()
    for item in all_items:
        assert item['id'] in backlog and item['id'] in requirements, item['id']
        spec = ROOT / item['spec']
        assert spec.is_file() and item['test'] in spec.read_text(), item['id']
        assert item['phase'] in (1, 2, 3, 4)
        assert item['state'] == 'Not Implemented' and item['test_state'] == 'Not Run'
    skills = sorted((ROOT / '.agents/skills').glob('*/SKILL.md'))
    assert len(skills) == 13
    for skill in skills:
        text = skill.read_text()
        assert text.startswith('---\n') and text.splitlines()[1] == f'name: {skill.parent.name}'
        assert 'description:' in text.split('---', 2)[1]
        for heading in ['適用範圍與觸發', '參考與前置條件', '工作流程', '禁止事項', '驗證與交付']:
            assert f'## {heading}' in text, skill
        for reference in re.findall(r'`([^`]+\.md)`', text):
            assert (ROOT / reference).is_file(), reference
    # Local Markdown references must resolve; source documents retain their original links.
    for path in ROOT.rglob('*.md'):
        if 'source' in path.relative_to(ROOT).parts:
            continue
        for target in re.findall(r'\]\(([^)]+)\)', path.read_text()):
            if '://' in target or target.startswith('#'):
                continue
            assert (path.parent / target.split('#')[0]).exists(), (path, target)
    manifest = (ROOT / 'docs/source/MANIFEST.md').read_text()
    for name, digest in re.findall(r'`([^`]+\.md)` SHA-256 `([a-f0-9]+)`', manifest):
        assert hashlib.sha256((ROOT / 'docs/source' / name).read_bytes()).hexdigest() == digest
    required = ['README.md','AGENTS.md','PRODUCT.md','REQUIREMENTS.md','ARCHITECTURE.md','DESIGN.md','INTERACTION.md','MOTION.md','API_REGISTRY.md','DATA_SOURCES.md','DATABASE.md','SECURITY.md','PRIVACY.md','TESTING.md','SKILLS_REGISTRY.md','ROADMAP.md','BACKLOG.md','CHANGELOG.md','.env.example']
    for name in required:
        assert (ROOT / name).is_file() and (ROOT / name).stat().st_size > 100, name
    tokens = json.loads((ROOT / 'design/tokens.json').read_text())
    assert tokens['direction'] == 'storybook-app-v2'
    assert 'pending user selection' in tokens['direction_status']
    assert set(tokens['variants']) == {'pocket','garden','post'}
    def luminance(hex_color):
        channels = [int(hex_color[i:i+2],16)/255 for i in (1,3,5)]
        linear = [v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4 for v in channels]
        return sum(v*w for v,w in zip(linear,[0.2126,0.7152,0.0722]))
    for pair in tokens['contrastPairs']:
        values = sorted([luminance(tokens['color'][pair['text']]),luminance(tokens['color'][pair['background']])])
        assert (values[1]+0.05)/(values[0]+0.05)>=pair['minimum'], pair
    print(json.dumps({'status':'Passed','main_features':len(features),'supplemental_groups':len(data['subrequirements']),'custom_skills':len(skills),'checks':['master checklist exact match','unique IDs','backlog and acceptance traceability','skill metadata and references','local document links','source hashes','required deliverables','v2 design token contrast pairs']},ensure_ascii=False))

if __name__ == '__main__':
    main()
