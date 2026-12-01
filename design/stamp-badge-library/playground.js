import {badgeDetail} from '../../apps/web/src/core/badge-view.js';
import {passportPanel,tasks} from '../../apps/web/src/local/discover.js';
import {createRepository,empty} from '../../apps/web/src/local/store.js';
import {node} from '../../apps/web/src/local/ui.js';

const el=id=>document.getElementById(id);
const today='2026-12-01';
const definitions={
    empty:[],
    demo:[],
    sample:[
        {id:'a',station:'taipei',place:'',kind:'visit',origin:'device'},
        {id:'b',station:'yingge',place:'ceramics',kind:'visit',origin:'device'},
        {id:'c',station:'yingge',place:'yingge-walk',kind:'walk',origin:'manual'},
        {id:'d',station:'yingge',place:'ceramics',kind:'exhibition',origin:'manual'}]
};
const response=await fetch('manifest.json');
if(!response.ok)el('status').textContent='無法載入素材索引';
else {
    const {assets}=await response.json();
    const sandbox=new Map();
    const repo=createRepository({getItem:key=>sandbox.get(key),setItem:(key,value)=>sandbox.set(key,value)});
    let data,selected=assets[0];
    const ctx={ui:{},webRoot:'../../apps/web/',get data(){return data;},go(){el('status').textContent='這裡是驗收工具；正式路由尚未開放新收藏。';},
        redraw:drawIntegration,change(fn,message){
            const draft=structuredClone(data);
            try{fn(draft);repo.save(draft);data=repo.load().data;el('status').textContent=message;drawIntegration();}
            catch(error){el('status').textContent=error.message;}
        },
        badgeCollection(parent){
            const title=node('h3','新收藏測試 · '+selected.id,parent);
            title.id='badge-preview-heading';
            badgeDetail(parent,{asset:selected,ctx,source:selected.src,preview:true,today});
        }};
    function record(row){return {...row,date:today,at:today+'T02:00:00Z'};}
    function fixture(){
        data=empty();
        data.visits=definitions[el('fixture').value].map(record);
        if(el('fixture').value==='demo')data.demoVisits=[record({id:'demo',station:'yingge',place:'',kind:'visit',origin:'demo'})];
        repo.save(data);drawIntegration();
    }
    function drawIntegration(){
        const host=el('integration');
        host.replaceChildren();
        (el('view').value==='tasks'?tasks:passportPanel)(host,ctx);
    }
    function picture(parent,asset,locked=false){
        const image=node('img',null,parent,locked?'locked':'');
        image.alt=asset.name;image.src=asset.src;return image;
    }
    function grid(){
        const host=el('grid');host.replaceChildren();
        for(const asset of assets.filter(row=>!el('category').value||row.category===el('category').value)){
            const button=node('button',null,host);button.type='button';
            picture(node('span',null,button,'stage'),asset);
            node('strong',asset.id+' '+asset.name+(asset.visualReview==='NEEDS_FIX'?' *':''),button);
            button.addEventListener('click',()=>{selected=asset;compare();drawIntegration();});
        }
    }
    function compare(){
        el('compare').replaceChildren();
        for(const [label,locked] of [['已解鎖樣式',false],['尚未解鎖樣式',true]]){
            const item=node('figure',null,el('compare'));
            picture(node('div',null,item,'stage'),selected,locked);
            node('figcaption',label,item);
        }
        el('issue').textContent=[selected.id,selected.name,selected.visualReview,selected.resolution.join(' × ')+' px',selected.issue].filter(Boolean).join('・');
    }
    el('category').addEventListener('change',grid);
    el('bg').addEventListener('change',()=>document.body.dataset.bg=el('bg').value);
    el('size').addEventListener('change',()=>document.body.style.setProperty('--size',el('size').value+'px'));
    el('view').addEventListener('change',drawIntegration);
    el('fixture').addEventListener('change',fixture);
    el('status').textContent='36 張已裁切，視覺待核准。';
    grid();compare();fixture();
}
