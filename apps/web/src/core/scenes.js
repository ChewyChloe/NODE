import {canUseArtwork} from './location-assets.js';
import {node} from '../local/ui.js';

export function resolveScene(manifest,context={},options={}){
    const {preview=false}=options;
    const available=manifest.assets.filter(asset=>canUseArtwork(asset,preview)&&
        (!context.feature||asset.uses.includes(context.feature)));
    if(context.manualId)return available.find(asset=>asset.id===context.manualId)??null;
    // A scene with explicit rain, sunset or night needs matching evidence.
    const neutral=asset=>asset.neutral;
    const ranked=available.filter(asset=>
        (asset.weather!=='rain'||context.weather==='rain')&&
        (!['sunset','night'].includes(asset.time)||asset.time===context.time)&&
        (!context.transport||!asset.transport||asset.transport===context.transport||asset.explore===context.explore))
        .map(asset=>({asset,score:
            Number(Boolean(context.weather)&&asset.weather===context.weather)*8+
            Number(Boolean(context.time)&&asset.time===context.time)*10+
            Number(Boolean(context.explore)&&asset.explore===context.explore)*9+
            Number(Boolean(context.transport)&&asset.transport===context.transport)*3+
            Number(Boolean(context.stationId)&&Boolean(asset.stationIds?.includes(context.stationId)))*10+
            Number(Boolean(context.placeId)&&Boolean(asset.placeIds?.includes(context.placeId)))*10+
            Number(neutral(asset))
        })).filter(item=>item.score>0).sort((a,b)=>b.score-a.score);
    return ranked[0]?.asset??available.find(neutral)??null;
}

export function sceneView(parent,{title='場景插畫',layers={}}={}){
    const view=node('figure',null,parent,'scene-view');
    const stage=node('div',null,view,'scene-stage');
    for(const key of ['background','objects','companion','weather','effects','info']){
        const layer=node('div',null,stage,'scene-layer scene-'+key);
        layer.dataset.layer=key;
        if(layers[key])layer.append(layers[key]);
    }
    const background=stage.querySelector('[data-layer=background]');
    const caption=node('figcaption',title,view);
    const status=node('p',null,view,'scene-status');status.setAttribute('role','status');
    const prior=new Map();
    let revision=0;
    function load(url){
        if(prior.has(url))return prior.get(url);
        const img=new Image();
        img.alt='';img.decoding='async';
        img.src=url;
        const task=img.decode().then(()=>img).catch(error=>{prior.delete(url);throw error;});
        if(prior.size>=3)prior.delete(prior.keys().next().value);
        prior.set(url,task);
        return task;
    }
    async function show(asset,url){
        const token=++revision;
        if(!asset){
            background.replaceChildren();caption.textContent=title;status.textContent='目前沒有可用場景。';return;
        }
        status.textContent='正在讀取場景…';
        try{
            const img=await load(url);
            if(token!==revision)return;
            img.className='scene-image';
            background.replaceChildren(img);
            caption.textContent=asset.name;
            status.textContent='';
        }catch{
            if(token!==revision)return;
            status.textContent='場景載入失敗。';
        }
    }
    return {view,show,preload:url=>load(url).catch(()=>null)};
}
