import {resolveScene,sceneView} from './scenes.js';
import {paintCompanion} from '../local/companion-view.js';
import {node} from '../local/ui.js';

let registry;
export async function attachWindowScene(parent,ctx,state,station){
    const manifestUrl=new URL('assets/scenes/manifest.json',document.baseURI);
    const container=node('div',null,parent);
    try{
        registry??=fetch(manifestUrl).then(response=>{
            if(!response.ok)throw new Error('場景索引無法載入');
            return response.json();
        }).catch(error=>{registry=null;throw error;});
        const manifest=await registry;
        if(!container.isConnected)return;
        parent.querySelector('.core-window')?.classList.add('has-scene-preview');
        const copy=node('p','場景插畫示意，與真實車窗位置無關。',container,'node-note');
        const badge=node('span',state.sim?'模擬情境':'手動瀏覽');
        const role=node('div');role.dataset.companion='';
        const button=node('button',null,role);button.type='button';button.dataset.companionTap='';
        const img=node('img',null,button);img.alt='';img.dataset.companionImage='';
        button.addEventListener('click',()=>ctx.react('tap'));
        paintCompanion(role,ctx.data.profile.role,ctx.mood);
        const controls=node('label',null,container,'scene-picker');
        node('span','車窗場景',controls,'scene-picker-label');
        const select=node('select',null,controls);select.setAttribute('aria-label','切換車窗場景');
        select.add(new Option('依瀏覽情境挑選',''));
        const categories={urban:'城市街景',railway:'鐵道與車窗',nature:'自然',culture:'地方文化',
            lifestyle:'市集與生活',weather:'雨天','time-of-day':'夕陽與夜間'};
        for(const [category,label] of Object.entries(categories)){
            const group=node('optgroup',null,select);group.label=label;
            for(const asset of manifest.assets.filter(item=>item.category===category&&
                resolveScene(manifest,{manualId:item.id,feature:'window'})))group.append(new Option(asset.name,asset.id));
        }
        select.value=state.sceneChoice??'';
        const scene=sceneView(container,{layers:{companion:role,info:badge}});
        const src=asset=>new URL(asset.src,manifestUrl).href;
        function update(){
            const asset=resolveScene(manifest,{manualId:select.value,transport:'rail',feature:'window',
                stationId:station.id,explore:state.sim?(station.id==='yingge'?'platform':'window'):undefined});
            scene.show(asset,asset?src(asset):'');
            const next=manifest.assets.find(item=>item.sceneType==='railway_platform'&&item.id!==asset?.id);
            if(next)scene.preload(src(next));
        }
        select.addEventListener('change',()=>{state.sceneChoice=select.value;update();});
        copy.dataset.mode=state.sim?'simulation':'manual';
        update();
    } catch {
        if(container.isConnected)node('p','目前無法載入場景，仍可瀏覽站序與地方故事。',container,'node-note');
    }
}
