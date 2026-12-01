from PIL import Image,ImageDraw,ImageFont
from scipy.ndimage import label,find_objects,distance_transform_edt
import numpy as np
from pathlib import Path
import hashlib,json
root=Path(__file__).resolve().parents[1]
existing=json.loads((root/'manifest.json').read_text())
ordered_names=[asset['slug']+' '+asset['name'] for asset in existing['assets']]
urls={num:existing['sources'][series]['url'] for series,num in zip('ABC',(3,1,2))}
flagged=set()
overview=Image.new('RGB',(1040,9*244),'#faf3ec')
draw=ImageDraw.Draw(overview)
font=ImageFont.load_default(size=18)
assets=[]
sources={}
for group,(series,kind,num) in enumerate(zip('ABC',('location','achievement','souvenir'),(3,1,2))):
 p=root/f'originals/{series}.png'
 im=Image.open(p)
 sources[series]={'src':str(p.relative_to(root)),'url':urls[num],'resolution':list(im.size),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()}
 data=np.array(im)
 alpha=data[:,:,3]
 cc,_=label(alpha>=64,np.ones((3,3)))
 counts=np.bincount(cc.ravel())
 components=[[] for _ in range(12)]
 for n,(ys,xs) in enumerate(find_objects(cc),1):
  if counts[n]<140:continue
  row=min(2,int(3*(ys.start+ys.stop)/(2*im.height)))
  col=min(3,int(4*(xs.start+xs.stop)/(2*im.width)))
  components[row*4+col].append(n)
 distance,nearest=distance_transform_edt(cc==0,return_indices=True)
 owner=cc[tuple(nearest)]
 for j,ids in enumerate(components):
  assert sum(counts[n]>6000 for n in ids)==1,(series,j,ids)
  mask=np.isin(owner,ids)&(distance<=np.sqrt(2))&(alpha>0)
  y,x=np.nonzero(mask)
  box=(slice(y.min(),y.max()+1),slice(x.min(),x.max()+1))
  pixels=data[box].copy();pixels[~mask[box]]=0
  tile=Image.fromarray(pixels)
  id=f'{series}{j+1:02d}'
  slug,name=ordered_names[group*12+j].split(' ',1)
  path=f'assets/{kind}/{slug}.png'
  out=root/path;out.parent.mkdir(parents=True,exist_ok=True);tile.save(out,optimize=True)
  assets.append({'id':id,'slug':slug,'name':name,'category':kind,'series':series,'source':sources[series]['src'],'src':path,'resolution':list(tile.size),'uses':['passport','tasks','share'],'processing':'EXTRACTED','visualReview':'NOT_REVIEWED','issue':None})
  tile.thumbnail((228,204))
  left=j%4*260;top=(group*3+j//4)*244
  overview.paste(tile,(left+(260-tile.width)//2,top+(210-tile.height)//2),tile)
  draw.text((left+12,top+215),id+' '+slug,fill='#232344',font=font)
(root/'manifest.json').write_text(json.dumps({'version':1,'sources':sources,'assets':assets},ensure_ascii=False,indent=2)+'\n')
overview.save(root/'overview.png',optimize=True)
