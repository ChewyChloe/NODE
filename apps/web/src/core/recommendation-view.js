import {loadPlaceData} from '../repository.js';
import {buildCompanionContext} from './companion-context.js';
import {advisoryFor} from './place-intelligence.js';
import {rankExploration,preferenceOptions} from './recommendation.js';
import {currentTrafficHandoff} from '../planning/handoff.js';
import {lensResult,range} from './lens.js';
import {localDay,taskProgress} from '../local/domain.js';
import {node,action,field,formFor,card} from '../local/ui.js';
import {aiPanel,aiRequest,runAi} from './ai.js';

export function rankForProfile(result,data,options={}){
    const learning=data.profile.recommendation?.learning===true;
    const blocks=options.demo?[]:(result?.recommendations??[]).filter(row=>
        advisoryFor(data.announcementDrafts??[],{id:row.id,day:localDay(row.visitStarts??Date.now())}).blocks).map(row=>row.id);
    const learnedTags=Object.create(null);
    if(learning&&!options.demo){
        const favorites=new Set(data.favorites.map(row=>row.place));
        const visits=new Set(data.visits.filter(row=>row.origin==='device'&&row.kind==='visit').map(row=>row.place));
        const tagsByPlace=new Map(options.catalog?.places.map(row=>[row.id,[row.type,...row.tags??[]]])??[]);
        for(const candidate of result?.recommendations??[]){
            tagsByPlace.set(candidate.id,[...tagsByPlace.get(candidate.id)??[],...candidate.tags??[]]);
        }
        for(const [id,tags] of tagsByPlace){
            const value=Number(favorites.has(id))+Number(visits.has(id));
            if(value)for(const tag of new Set(tags.filter(Boolean)))learnedTags[tag]=(learnedTags[tag]??0)+value;
        }
    }
    return rankExploration(result,{blockedPlaces:blocks,allowScheduled:true,learnedTags,
        preferences:{...data.profile.recommendation,interests:data.profile.interests,community:data.profile.community},
        visits:learning?data.visits:[],favorites:learning?data.favorites:[],
        taskIds:learning?taskProgress(data.visits,localDay().slice(0,7)).filter(t=>!t.complete).map(t=>t.id):[],
        feedback:learning?data.recommendationFeedback:[],...options
    });
}

export function recommendationPage(parent,ctx){
    const profile=ctx.data.profile;
    const saved=profile.recommendation??{};
    const ui=ctx.ui.recommendation??={novelty:saved.novelty??50,demo:false,skip:[],recent:[],random:null};
    const tools=node('div',null,parent,'core-segments');
    action(tools,ui.demo?'返回交通資料模式':'使用示意路線範圍',()=>{
        ui.demo=!ui.demo;ui.skip=[];ui.recent=[];ui.random=null;ctx.redraw();
    });
    action(tools,'回到時間透鏡',()=>ctx.go('core-lens'),'node-text');
    node('p',ui.demo?'示意班表及熟悉地點，不能作為出行建議。':'僅使用時間透鏡或規劃引擎的可行結果。',parent,'node-note');
    const label=value=>value<34?'熟悉日常':value<67?'半陌生探索':'完全陌生';
    const controls=node('div',null,parent,'core-controls');
    range(controls,'探索陌生程度',ui.novelty,{min:0,max:100},label,value=>{ui.novelty=value;ui.random=null;refresh();});
    field(controls,'當次交通方式','sessionMode',{options:preferenceOptions.transport.map(value=>[value,display(value)]),value:ui.transport??'不限'})
        .addEventListener('change',event=>{ui.transport=event.target.value==='不限'?undefined:event.target.value;refresh();});
    const currentContext=node('details',null,controls);
    node('summary','只調整這次探索',currentContext);
    for(const [key,label] of [['budget','本次預算上限（元）'],['walkMeters','本次步行上限（公尺）']]){
        const input=field(currentContext,label,key,{type:'number',value:ui[key]??''});
        input.min='0';input.max='100000';
        input.addEventListener('input',()=>{
            const value=input.valueAsNumber;
            if(input.validity.valid){ui[key]=Number.isFinite(value)?value:undefined;refresh();}
        });
    }
    action(controls,'從可行方案隨機挑選',()=>{
        ui.random=Math.random();
        if(ui.last&&!ui.recent.includes(ui.last))ui.recent=[...ui.recent.slice(-2),ui.last];
        refresh();
    });
    const output=node('div',null,parent,'core-results');output.setAttribute('aria-live','polite');
    let catalog;
    function refresh(){
        const current=ctx.ui.lens;
        const state=ui.demo?{demo:true,depart:600,arrive:792,buffer:profile.buffer}:current?.demo?{}:current??{};
        const handoff=window.nodePlanningContext;
        const usable=currentTrafficHandoff(handoff,ctx.data.events,Date.now(),navigator.onLine);
        const result=ui.demo?lensResult(state,handoff):!usable?null:current&&!current.demo?lensResult(state,handoff):
            {...handoff.result,arriveBy:handoff.request.arriveBy};
        const outcome=rankForProfile(result,ctx.data,{
            weather:buildCompanionContext(ctx.data,{handoff,online:navigator.onLine,demo:ui.demo}).weather,
            catalog,demo:ui.demo,session:ui,recent:ui.recent,random:ui.random===null?null:()=>ui.random,
            ...(ui.demo?{visits:[{origin:'device',kind:'visit',station:'yingge',place:'ceramics'}],
                favorites:[{place:'ceramics'}],taskIds:[],feedback:[]}: {})
        });
        output.replaceChildren();
        ui.last=outcome.ranked[0]?.id??null;
        if(!outcome.ranked.length)card(output,'暫無可行探索',outcome.reason,'purple');
        for(const item of outcome.ranked){
            const tile=card(output,item.title,item.reasons.join('・'),'lime');
            if(!ui.demo){
                action(tile,'查看時間透鏡',()=>{
                    ctx.ui.lens={...(current&&!current.demo?current:{}),demo:false,selected:item.id};
                    ctx.go('core-lens');
                });
                action(tile,'在地圖查看',()=>{ctx.ui.placeStation=item.station;ctx.go('map');},'node-text');
            }
            if(!ui.demo)explainWithAi(tile,item.title,item.reasons,false);
            action(tile,'暫時略過',()=>{ui.skip=[...ui.skip,item.id];refresh();},'node-text');
            if(profile.recommendation?.learning===true&&!ui.demo)action(tile,'不感興趣',()=>ctx.change(d=>{
                if(!d.recommendationFeedback.includes(item.id))d.recommendationFeedback.push(item.id);
            },'已儲存偏好'),'node-text');
        }
        if(ui.skip.length)action(output,'清除本次略過',()=>{ui.skip=[];refresh();},'node-text');
        if(outcome.excluded.length){
            const list=node('details',null,output);
            node('summary','未推薦的原因',list);
            for(const item of outcome.excluded){
                const row=node('div',null,list,'node-excluded');
                node('p',item.title+'：'+item.reasons.join('、'),row);
                if(!ui.demo)explainWithAi(row,item.title,item.reasons,true);
            }
        }
    }
    refresh();
    loadPlaceData().then(value=>{if(output.isConnected){catalog=value;refresh();}}).catch(()=>{});
    const section=node('details',null,parent,'node-card cream');
    node('summary','長期推薦偏好',section);
    const {form,finish}=formFor(section,'儲存推薦偏好',values=>{
        const optional=name=>values.get(name)===''?null:Number(values.get(name));
        const next={category:values.getAll('category'),food:values.get('food'),transport:values.get('transport'),
            setting:values.get('setting'),crowd:values.get('crowd'),learning:values.has('learning'),
            budget:optional('budget'),walkMeters:optional('walkMeters'),novelty:ui.novelty};
        if([next.budget,next.walkMeters].some(n=>n!==null&&(!Number.isInteger(n)||n<0||n>100000)))throw new Error('請輸入 0 到 100000 的整數');
        ctx.change(draft=>{draft.profile.recommendation=next;},'推薦偏好已儲存');
    });
    const categories=node('fieldset',null,form,'node-checks');
    node('legend','景點與藝文興趣',categories);
    for(const value of preferenceOptions.category){
        const checkbox=field(categories,value,'category',{type:'checkbox',value:saved.category?.includes(value)});checkbox.value=value;
    }
    for(const [key,label] of Object.entries({food:'餐飲偏好',transport:'交通方式',setting:'室內或戶外',crowd:'人潮偏好'})){
        field(form,label,key,{options:preferenceOptions[key].map(value=>[value,display(value)]),value:saved[key]??preferenceOptions[key][0]});
    }
    field(form,'最高預算（元，選填）','budget',{type:'number',value:saved.budget??''});
    field(form,'步行距離上限（公尺，選填）','walkMeters',{type:'number',value:saved.walkMeters??''});
    field(form,'同意使用本機收藏、造訪與任務來排序','learning',{type:'checkbox',value:saved.learning});
    finish();
    action(section,'重設學習紀錄',()=>ctx.change(d=>{d.recommendationFeedback=[];ui.recent=[];ui.skip=[];},'已清除推薦回饋'),'node-text');
    action(section,'公益偏好設定',()=>ctx.go('local-settings'),'node-text');
}
const display=value=>({rail:'台鐵',bus:'公車',walk:'步行'}[value]??value);

/** A plain-language explanation written by AI from the rule engine's reasons only. */
function explainWithAi(parent,title,reasons,excluded){
    aiPanel(parent,excluded?'AI 說明為什麼沒推薦':'AI 說明推薦原因',tools=>{
        const status=node('p',null,parent,'node-note');status.setAttribute('role','status');
        const ask=action(tools,excluded?'為什麼沒推薦？':'用白話說明',()=>runAi(ask,status,async()=>{
            const {text}=await aiRequest('/api/ai/explain',{title,facts:reasons,excluded});
            status.textContent='AI：'+text+'（只根據上方列出的原因改寫）';
        }),'node-text');
    });
}
