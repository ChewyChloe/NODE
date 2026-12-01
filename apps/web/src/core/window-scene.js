import {resolveScene,sceneView} from './scenes.js';
import {paintCompanion} from '../local/companion-view.js';
import {node,action} from '../local/ui.js';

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
        const controls=node('details',null,container,'scene-picker');
        const trigger=node('summary',null,controls);
        node('span','車窗場景',trigger,'scene-picker-label');
        const selected=node('strong',null,trigger);
        const body=node('div',null,controls,'scene-picker-body');
        const filters=node('div',null,body,'scene-picker-filters');
        filters.setAttribute('role','group');
        filters.setAttribute('aria-label','場景分類');
        const options=node('div',null,body,'scene-picker-options');
        const categories={railway:'鐵道',urban:'城市',nature:'自然',culture:'文化',
            lifestyle:'生活',weather:'雨天','time-of-day':'夕陽與夜間'};
        const assets=manifest.assets.filter(asset=>resolveScene(manifest,{manualId:asset.id,feature:'window'}));
        const scene=sceneView(container,{layers:{companion:role,info:badge}});
        const src=asset=>new URL(asset.src,manifestUrl).href;
        let filter=assets.find(asset=>asset.id===state.sceneChoice)?.category??'railway';
        function choose(id){
            state.sceneChoice=id;controls.open=false;trigger.focus();update();
        }
        const automatic=action(body,'自動選景',()=>choose(''),'scene-picker-auto');
        body.insertBefore(automatic,filters);
        function drawChoices(){
            for(const filterButton of filters.children){
                filterButton.setAttribute('aria-pressed',String(filterButton.dataset.category===filter));
            }
            options.replaceChildren();
            for(const asset of assets.filter(item=>item.category===filter)){
                const item=action(options,'',()=>choose(asset.id),'scene-picker-option');
                item.setAttribute('aria-pressed',String(state.sceneChoice===asset.id));
                const thumb=node('img',null,item);thumb.alt='';thumb.src=src(asset);thumb.loading='lazy';
                node('span',asset.name,item);
            }
        }
        for(const [category,label] of Object.entries(categories)){
            const filterButton=action(filters,label,()=>{filter=category;drawChoices();},'scene-picker-filter');
            filterButton.dataset.category=category;
        }
        function update(){
            const asset=resolveScene(manifest,{manualId:state.sceneChoice,transport:'rail',feature:'window',
                stationId:station.id,explore:state.sim?(station.id==='yingge'?'platform':'window'):undefined});
            selected.textContent=state.sceneChoice?asset?.name??'選擇場景':'自動選景';
            automatic.setAttribute('aria-pressed',String(!state.sceneChoice));
            scene.show(asset,asset?src(asset):'');
            const next=assets.find(item=>item.sceneType==='railway_platform'&&item.id!==asset?.id);
            if(next)scene.preload(src(next));
        }
        controls.addEventListener('toggle',()=>{if(controls.open)drawChoices();});
        controls.addEventListener('keydown',event=>{
            if(event.key==='Escape'&&controls.open){controls.open=false;trigger.focus();}
        });
        copy.dataset.mode=state.sim?'simulation':'manual';
        update();
    } catch {
        if(container.isConnected)node('p','目前無法載入場景，仍可瀏覽站序與地方故事。',container,'node-note');
    }
}
