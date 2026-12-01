"""Preserve original RGBA artwork and detach the twelve scenes in each sheet."""
from pathlib import Path
import hashlib
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, find_objects, label

root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'manifest.json').read_text())
overview=Image.new('RGB',(1040,1404),'#faf3ec')
draw=ImageDraw.Draw(overview)
font=ImageFont.load_default(size=17)
for variant,source in manifest['sources'].items():
    path=root/source['src']
    im=Image.open(path)
    rgba=np.array(im)
    alpha=rgba[:,:,3]
    components,_=label(alpha>=64,np.ones((3,3)))
    sizes=np.bincount(components.ravel())
    groups=[[] for _ in range(12)]
    for n,(ys,xs) in enumerate(find_objects(components),1):
        if sizes[n]<400:
            continue
        row=min(2,int(3*(ys.start+ys.stop)/(2*im.height)))
        col=min(3,int(4*(xs.start+xs.stop)/(2*im.width)))
        groups[row*4+col].append(n)
    distance,nearest=distance_transform_edt(components==0,return_indices=True)
    owner=components[tuple(nearest)]
    source.update(resolution=list(im.size),sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    for asset in (row for row in manifest['assets'] if row['variant']==variant):
        j=asset['slot']-1
        ids=groups[j]
        if sum(sizes[n]>70000 for n in ids)!=1:
            raise ValueError(asset['id']+'：前景分離不明確')
        keep=np.isin(owner,ids)&(distance<=np.sqrt(2))&(alpha>0)
        ys,xs=np.nonzero(keep)
        box=(slice(ys.min(),ys.max()+1),slice(xs.min(),xs.max()+1))
        pixels=rgba[box].copy()
        pixels[~keep[box]]=0
        tile=Image.fromarray(pixels)
        output=root/asset['src']
        output.parent.mkdir(parents=True,exist_ok=True)
        tile.save(output,optimize=True)
        asset.update(resolution=list(tile.size),processing='EXTRACTED',visualReview=asset.get('visualReview','NOT_REVIEWED'))
        tile.thumbnail((225,195))
        x=j%4*260
        y=((int(variant[-1])-1)*3+j//4)*234
        overview.paste(tile,(x+(260-tile.width)//2,y+(202-tile.height)//2),tile)
        draw.text((x+12,y+205),asset['id'],fill='#232344',font=font)
(root/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
overview.save(root/'overview.png',optimize=True)
