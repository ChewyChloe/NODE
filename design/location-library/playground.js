import {createLocationAssetRegistry} from '../../apps/web/src/core/location-assets.js';

const get=id=>document.getElementById(id);
const card=get('card'), image=get('image'), panel=get('asset');
function thumbnail(parent,asset) {
    if(!asset){parent.textContent='素材待提供或待核准';return;}
    const img=document.createElement('img');
    img.src=asset.src;
    img.alt=asset.name;
    parent.replaceChildren(img);
    img.addEventListener('error',()=>{img.replaceWith('PNG 無法讀取');},{once:true});
}
try {
    const response=await fetch('./manifest.json');
    if(!response.ok)throw new Error('索引讀取失敗');
    const manifest=await response.json();
    const preview=createLocationAssetRegistry(manifest,{preview:true});
    const release=createLocationAssetRegistry(manifest);
    const processed=preview.entries.filter(item=>item.processing==='EXTRACTED').length;
    get('status').textContent=processed===12?'12 張已裁切，請逐張核對視覺。':'等待原始 PNG，目前只有分類索引及測試元件。';
    get('overview').hidden=processed!==12;
    for(const asset of preview.entries)panel.add(new Option(asset.name,asset.id));
    function redraw(){
        const asset=preview.entries.find(item=>item.id===panel.value);
        const rendered=preview.resolve({assetId:asset.id});
        get('stage').dataset.bg=get('bg').value;
        document.body.style.setProperty('--size',get('size').value+'px');
        image.hidden=!rendered;
        if(rendered){image.src=rendered.src;image.alt=rendered.name;}
        else image.removeAttribute('src');
        get('caption').textContent=rendered?'':'等待原始素材';
        get('metadata').textContent=[asset.id,asset.category,asset.processing,asset.visualReview,
            asset.resolution?asset.resolution.join(' × ')+' px':'解析度待讀取'].join(' · ');
        get('card-label').textContent=asset.name;
        thumbnail(card,preview.resolve({assetId:asset.id}));
        get('release').textContent=release.resolve({assetId:asset.id})?.name??'尚未核准';
    }
    image.addEventListener('error',()=>{get('caption').textContent='PNG 無法讀取';image.hidden=true;});
    for(const id of ['asset','bg','size'])get(id).addEventListener('change',redraw);
    for(const [stationId,name] of [['taipei','臺北車站'],['yingge','鶯歌車站'],['zhongli','中壢車站']]){
        const item=document.createElement('li');
        item.textContent=name;
        const slot=document.createElement('div');slot.className='slot';
        thumbnail(slot,preview.resolve({stationId,placeType:'station',context:'map'}));
        item.append(slot);get('map').append(item);
    }
    redraw();
} catch(error){get('status').textContent=error.message;}
