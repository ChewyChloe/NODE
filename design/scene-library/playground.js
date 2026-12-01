import {resolveScene,sceneView} from '../../apps/web/src/core/scenes.js';
import {moods,roleNames} from '../../apps/web/src/local/companion.js';
import {paintCompanion} from '../../apps/web/src/local/companion-view.js';
import {createLocationAssetRegistry} from '../../apps/web/src/core/location-assets.js';
import {node} from '../../apps/web/src/local/ui.js';

const el=id=>document.getElementById(id);
async function read(url){
    const response=await fetch(url);
    if(!response.ok)throw Error('素材索引無法讀取');
    return response.json();
}
try {
    const [manifest,places]=await Promise.all([read('manifest.json'),read('../location-library/manifest.json')]);
    const local=createLocationAssetRegistry(places,{preview:true});
    const categoryLabels={urban:'城市',railway:'鐵道',nature:'自然',culture:'文化',lifestyle:'生活',weather:'天氣','time-of-day':'時段'};
    for(const category of new Set(manifest.assets.map(a=>a.category)))el('category').add(new Option(categoryLabels[category],category));
    for(const [id,name] of Object.entries(roleNames))el('role').add(new Option(name,id));
    const role=node('div');role.dataset.companion='';
    const button=node('button',null,role);button.type='button';button.dataset.companionTap='';
    const avatar=node('img',null,button);avatar.alt='';avatar.dataset.companionImage='';
    const object=node('div');
    const scene=sceneView(el('stage'),{layers:{companion:role,objects:object,info:node('span','情境試放')}});
    const stage=scene.view.querySelector('.scene-stage');
    let activeId;
    function filtered(){
        const category=el('category').value;
        return {...manifest,assets:manifest.assets.filter(a=>!category||a.category===category)};
    }
    function choices(){
        const control=el('scene');control.options.length=1;
        for(const row of filtered().assets)control.add(new Option(row.name,row.id));
        if(el('category').value)control.selectedIndex=1;
    }
    function update(){
        const catalog=filtered();
        const asset=resolveScene(catalog,{manualId:el('scene').value,time:el('time').value,
            weather:el('weather').value,transport:el('transport').value},{preview:true});
        if(activeId!==(asset?.id??null)){
            activeId=asset?.id??null;
            scene.show(asset,asset?.src);
            const original=asset&&manifest.sources[asset.variant];
            el('source').href=original?.url??'manifest.json';
            el('meta').textContent=asset?[asset.id,asset.resolution.join(' × ')+' px',asset.visualReview].join('・'):'沒有符合這組條件的場景。';
        }
        stage.dataset.bg=el('bg').value;
        stage.toggleAttribute('data-no-motion',el('motion').value==='off');
        stage.style.setProperty('--scene-ratio',el('ratio').value);
        el('stage').style.setProperty('--test-width',el('width').value+'px');
        stage.style.setProperty('--scene-role-x',el('x').value+'%');
        stage.style.setProperty('--scene-role-y',el('y').value+'%');
        stage.style.setProperty('--scene-role-size',el('role-size').value+'%');
        role.hidden=!el('role').value;
        if(!role.hidden)paint(el('pose').value);
        const overlay=local.resolve({assetId:el('object').value});
        object.replaceChildren();
        if(el('object').value&&overlay){const img=node('img',null,object);img.alt='';img.src='../location-library/'+overlay.src;}
    }
    function paint(state){
        paintCompanion(role,el('role').value,{state,copy:moods[state]},
            {source:asset=>'../../apps/web/'+asset.src,animate:el('motion').value==='on'});
    }
    button.addEventListener('click',()=>paint('tap'));
    el('category').addEventListener('change',()=>{choices();update();});
    for(const id of ['scene','time','weather','transport','bg','ratio','width','role','pose','x','y','role-size','motion','object']){
        el(id).addEventListener('input',update);
    }
    choices();update();
}catch(error){el('meta').textContent=error.message;}
