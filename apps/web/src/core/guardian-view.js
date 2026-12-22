import {nodeApi,settleClock} from './api.js';
import {currentWeather} from './context-evidence.js';
import {journeyDecision,journeyReminders} from '../planning/guardian.js';
import {advisoryFor} from './place-intelligence.js';
import {localDay} from '../local/domain.js';
import {action,node,choiceField} from '../local/ui.js';

const watchable=new Set(['waiting','confirmed','commuting','exploring','paused','warning','replanning']);
const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const minutes=seconds=>Math.ceil(seconds/60);

export function guardianPanel(parent,ctx,journey,event) {
    if(!watchable.has(journey.status)||!journey.planInputs?.corridor)return;
    const panel=node('section',null,parent,'guardian-monitor');
    const label=node('h3','行程守護',panel);
    const status=node('p','請核對目前所在站點後更新交通。',panel,'guardian-status');
    status.setAttribute('role','status');
    const source=node('p','App 需保持開啟才會更新',panel,'node-note');
    const remaining=node('p',null,panel,'guardian-remaining');
    const actions=node('div',null,panel,'core-segments');
    const needsLocation=['commuting','exploring','paused','warning','replanning'].includes(journey.status);
    const stationChoices=[...new Set([journey.origin,...journey.planInputs.stationIds??[]])].filter(id=>id!==journey.destination)
        .map(id=>[id,journey.legs.find(leg=>leg.from===id)?.fromLabel??ctx.stations?.find(row=>row.id===id)?.name??id]);
    const station=choiceField(panel,'目前所在站點','guardianStation',needsLocation?[['','未確認'],...stationChoices]:stationChoices,needsLocation?'':undefined);
    let loaded,requestedAt=0,pending,version=0,lastDecision,committing=false;
    const reminderLead=ctx.data.profile.reminders?.lead??5;
    const localPrefs=ctx.data.profile.reminders;
    const details=action(actions,'比較後續方案',()=>{
        const sheet=node('dialog',null,panel,'corridor-sheet');
        const heading=node('h3','後續方案',sheet);
        heading.id='guardian-plan-choices';
        sheet.setAttribute('aria-labelledby',heading.id);
        for(const {action:description,comparison} of lastDecision.options){
            const {before,after,delta}=comparison;
            const block=node('section',null,sheet,'guardian-comparison');
            node('h4',description,block);
            node('p','重新試算 '+clock.format(after.arrival)+(before.arrival===null?'':'・原方案 '+clock.format(before.arrival)),block);
            node('p','探索 '+minutes(before.explorationSeconds)+' → '+minutes(after.explorationSeconds)+' 分・轉乘 '+before.transfers+' → '+after.transfers+' 次',block);
            node('p','交通費 '+(before.fare??'待確認')+' → '+(after.fare??'待確認')+'・'+lastDecision.source,block,'node-note');
            if(delta.arrival!==null)node('p','抵達時間變化 '+Math.round(delta.arrival/60000)+' 分鐘',block);
        }
        action(sheet,'前往規劃頁確認',()=>window.dispatchEvent(new CustomEvent('node:resume-journey',{detail:{
            row:journey,depart:localInput(journey.depart),deadline:localInput(journey.deadline),confirmedStation:station.value
        }})));
        action(sheet,'關閉',()=>sheet.close(),'node-text');
        sheet.addEventListener('close',()=>sheet.remove(),{once:true});
        sheet.showModal();
    },'node-action');
    details.hidden=true;

    function draw(now=Date.now()){
        if(!panel.isConnected||document.hidden)return;
        const request=station.value?{
            origin:station.value,destination:journey.destination,departAt:journey.depart,
            modes:journey.planInputs.mode.split(','),maxWalkMeters:journey.planInputs.maxWalk?Number(journey.planInputs.maxWalk):null,
            maxFare:journey.planInputs.maxFare?Number(journey.planInputs.maxFare):null}:null;
        const placeClosed=journey.placeId&&advisoryFor(ctx.data.announcementDrafts,{id:journey.placeId,day:localDay(now)}).blocks;
        const plannedPlace=loaded?.planning?.places?.find(row=>row.id===journey.placeId);
        const weather=plannedPlace?.outdoor?currentWeather(loaded?.weather,{now,station:plannedPlace.station,online:navigator.onLine}):null;
        const decision=journeyDecision({journey,request,evidence:loaded?.planning,now,online:navigator.onLine,
            event:event??null,placeClosed,weatherHold:weather?.rain==='rain'});
        lastDecision=decision;
        status.textContent=[decision.title,decision.reason].filter(Boolean).join('・');
        panel.dataset.status=decision.status;
        label.textContent=decision.status==='replan'||decision.status==='late'?'請先查看交通提醒':'行程守護';
        remaining.textContent=decision.remainingSeconds==null?'':minutes(decision.remainingSeconds)+' 分鐘';
        source.textContent=decision.validUntil>now?'前景查核・有效至 '+clock.format(decision.validUntil)+(decision.mode==='SCHEDULED'?'・班表推估':''):'前景查核・背景、鎖定及關閉後的提醒待驗。';
        details.hidden=!decision.options?.length;
        const alert=journeyReminders(journey,decision,{now,lead:reminderLead,online:navigator.onLine})
            .find(item=>!ctx.data.reminderHistory.some(row=>row.id===item.id));
        if(alert&&!committing){
            committing=true;
            if(alert.priority>=3)window.dispatchEvent(new CustomEvent('node:guardian-alert',{detail:alert}));
            if(ctx.data.profile.notices&&!localPrefs?.muted)ctx.change(data=>{
                if(data.reminderHistory.some(row=>row.id===alert.id))return;
                data.reminderHistory=[...data.reminderHistory.slice(-99),{...alert,at:alert.createdAt}];
            },alert.title);
        }
    }
    async function refresh(force=false){
        if(document.hidden||!navigator.onLine||!station.value||pending||!panel.isConnected)return;
        const now=Date.now();
        if(now>=journey.deadline||localDay(now)!==localDay(journey.depart)||!force&&now-requestedAt<120000)return;
        requestedAt=now;
        const controller=new AbortController();
        pending=controller;
        const token=++version;
        const timeout=setTimeout(()=>controller.abort(),12000);
        const query={id:journey.planInputs.corridor,date:localDay(journey.depart),origin:station.value,destination:journey.destination,guardian:'1',...(journey.planInputs.mode.includes('bike')?{bike:'1'}:{})};
        try{
            const response=await nodeApi('/api/corridor-evidence?'+new URLSearchParams(query),{signal:controller.signal,cache:'no-store'});
            if(!response.ok)throw new Error();
            const value=settleClock(await response.json());
            if(panel.isConnected&&version===token)loaded=value;
        }catch{if(version===token)loaded=null;}
        finally{
            clearTimeout(timeout);
            if(pending===controller)pending=null;
            draw();
        }
    }
    action(actions,'更新交通',()=>refresh(Date.now()-requestedAt>=30000),'node-text');
    station.addEventListener('change',()=>{
        ++version;
        pending?.abort();
        pending=null;loaded=null;requestedAt=0;
        draw();
        refresh();
    });
    function resume(){
        if(!document.hidden){draw();refresh();}
    }
    const listeners=new AbortController();
    for(const event of ['online','offline'])window.addEventListener(event,resume,{signal:listeners.signal});
    document.addEventListener('visibilitychange',resume,{signal:listeners.signal});
    const timer=setInterval(()=>{
        if(!panel.isConnected){pending?.abort();listeners.abort();clearInterval(timer);return;}
        resume();
    },5000);
    resume();
}

function localInput(at){
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'}).format(at).replace(' ','T');
}
