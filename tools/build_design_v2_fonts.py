"""Build local prototype-only font subsets from pinned, separately acquired sources.

No network or installers. Keep OFL notices, rename modified font primary names.
Requires the environment's existing fontTools package. Not a production font pipeline.
"""
from pathlib import Path
import argparse
import hashlib
import json
import shutil
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.varLib.instancer import instantiateVariableFont

ROOT=Path(__file__).resolve().parents[1]

def build(source_dir):
    target=ROOT/'docs/prototypes/v2/assets/fonts'
    target.mkdir(parents=True,exist_ok=True)
    content=''.join(p.read_text() for p in (ROOT/'docs/prototypes/v2').glob('*') if p.suffix in ['.js','.html','.css'])
    codes={ord(c) for c in content if ord(c)>=32} | set(range(32,127))
    output=[]
    for source,name,weight,family in [('huninn.ttf','node-rounded-study.ttf',None,'NODE Study Rounded'),('noto.ttf','node-ui-study.ttf',400,'NODE Study UI'),('noto.ttf','node-ui-bold-study.ttf',650,'NODE Study UI Bold')]:
        font=TTFont(source_dir/source,recalcTimestamp=False)
        missing=sorted(c for c in codes if c>=0x3000 and c not in font.getBestCmap())
        if missing:raise RuntimeError(f'{source} missing characters: '+''.join(map(chr,missing)))
        if weight is not None:font=instantiateVariableFont(font,{'wght':weight},inplace=False)
        options=subset.Options();options.name_IDs=['*'];options.name_legacy=True;options.name_languages=['*'];options.recalc_timestamp=False
        job=subset.Subsetter(options=options);job.populate(unicodes=codes);job.subset(font)
        for record in font['name'].names:
            if record.nameID in [1,3,4,6,16]:
                value=family.replace(' ','') if record.nameID==6 else family
                record.string=value.encode(record.getEncoding(),errors='replace')
        path=target/name;font.save(path)
        output.append({'file':name,'source':source,'source_sha256':hashlib.sha256((source_dir/source).read_bytes()).hexdigest(),'output_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'bytes':path.stat().st_size,'family':family,'weight':weight or 400,'purpose':'prototype subset only','glyphs':len(font.getBestCmap())})
    for name in ['huninn-OFL.txt','noto-OFL.txt']:shutil.copyfile(source_dir/name,target/name)
    manifest={'observed_date':'2026-11-28','fonts':output,'sources':{'huninn':{'repo':'https://github.com/justfont/open-huninn-font','commit':'f240f9071a78298f379bc087cae2010df11cf477','path':'font/jf-openhuninn-2.1.ttf','license':'SIL OFL 1.1 with upstream notices'},'noto':{'repo':'https://github.com/google/fonts','commit':'5026800714d07231937d92eb4cceabf06e05d74e','path':'ofl/notosanstc/NotoSansTC[wght].ttf','license':'SIL OFL 1.1'}},'modifications':'Subset to prototype characters, instantiate UI weights, rename modified primary family names; preserve copyright/license records. No paid fonts or OS font installation.','verification':'Downloaded via verified HTTPS at immutable commit URLs; local SHA-256 records identify received bytes, not a separate upstream-signed checksum.'}
    (target/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'fonts':len(output),'total_bytes':sum(x['bytes'] for x in output),'unicode_points_requested':len(codes)}))

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--source-dir',type=Path,required=True);build(parser.parse_args().source_dir)
