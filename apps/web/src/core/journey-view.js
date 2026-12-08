import {createJourneyMemory} from './journey-memory.js';
import {currentTrafficHandoff} from '../planning/handoff.js';
import {guardianPanel} from './guardian-view.js';
import {localDay,newId,stations,places} from '../local/domain.js';
import {action,card,field,formFor,node,sheetRow,moreFields,stationInput} from '../local/ui.js';
import {pills,linkRow,RouteTimeline,glyph} from './place-ui.js';

const TABS={draft:['draft'],active:['candidate','confirmed','waiting','commuting','exploring','paused','replanning','warning'],done:['completed','cancelled','stopped']};
const tabOf=status=>Object.keys(TABS).find(key=>TABS[key].includes(status))??'active';
import {availableJourneyStates,eventFingerprint,journeyLabels,moveJourney,newJourney,reconfirmJourney,refreshJourney,validJourney} from '../planning/journey.js';

const format=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'});
const inputTime=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'});
const asInput=instant=>inputTime.format(instant).replace(' ','T');
const eventFor=(data,id)=>data.events.find(event=>event.id===id);
export function refreshJourneys(data,now=Date.now()){
    const results=data.journeys.map(row=>refreshJourney(row,eventFor(data,row.eventId),now,globalThis.navigator?.onLine!==false));
    if(results.every((row,index)=>row===data.journeys[index]))return false;
    data.journeys=results;
    return true;
}
export function journeys(parent,ctx){
    const selected=ctx.data.journeys.find(row=>row.id===ctx.ui.journeyId);
    const calendar=ctx.ui.calendarPlan;
    const lens=ctx.ui.lensHandoff?.original===window.nodePlanningContext?ctx.ui.lensHandoff:null;
    const plan=lens?.plan??window.nodePlanningContext;
    if(selected){
        // Back from a journey returns to the list, not to the previous page.
        const back=parent.querySelector('.place-top button');
        if(back){const fresh=back.cloneNode(true);back.replaceWith(fresh);fresh.addEventListener('click',()=>{ctx.ui.journeyId=null;ctx.redraw();});}
        detail(parent,ctx,selected);return;
    }
    const latest=[...ctx.data.journeys].reverse();
    const count=key=>latest.filter(row=>tabOf(row.status)===key).length;
    const tab=ctx.ui.journeyTab??='draft';
    const tabs=pills(parent,'行程狀態',[['draft','草稿（'+count('draft')+'）'],['active','規劃中（'+count('active')+'）'],['done','已完成（'+count('done')+'）']],tab,
        value=>{ctx.ui.journeyTab=value;ctx.redraw();});
    tabs.classList.add('is-lime');
    const eligible=currentTrafficHandoff(plan,ctx.data.events,Date.now(),navigator.onLine);
    const options=eligible?(lens?[lens.candidate]:[plan.result.baseline,plan.result.fallback,...plan.result.recommendations].filter(Boolean)):[];
    for(const candidate of options){
        if(!navigator.onLine||candidate.arrival>plan.request.arriveBy)continue;
        const title=candidate===plan.result.fallback?'公車備案':candidate.title??'直接前往';
        action(parent,(plan.result.source==='scheduled'?'保存班表方案・':'保存交通候選・')+title,()=>ctx.change(data=>{
            const now=Date.now();
            if(!currentTrafficHandoff(plan,data.events,now,navigator.onLine))throw new Error('交通或行事曆資料已有異動，請重新規劃');
            const existing=data.journeys.find(row=>row.id===plan.journeyId);
            if(existing&&!['draft','replanning','candidate'].includes(existing.status))throw new Error('請先在原行程選擇重新規劃');
            const event=eventFor(data,plan.trip.calendarEventId);
            if(plan.trip.calendarEventId&&!event)throw new Error('原行事曆行程已移除，請重新規劃');
            const fields={id:plan.journeyId,origin:plan.request.origin,destination:plan.request.destination,
                depart:plan.request.departAt,deadline:plan.request.arriveBy,buffer:plan.request.bufferSeconds/60,
                eventId:event?.id??null,eventVersion:eventFingerprint(event),stationId:candidate.station??null,placeId:candidate.id??null};
            const inputs={corridor:plan.trip.corridor,mode:plan.trip.mode,maxWalk:plan.trip.maxWalk,maxFare:plan.trip.maxFare,
                preference:plan.trip.preference,preferredPlace:candidate.id??'',stationIds:plan.stationIds??[]};
            const row=existing?{...existing,...fields,review:false}:newJourney(fields,now);
            const evidence={...row,source:plan.result.source,validUntil:plan.result.validUntil,asOf:plan.result.asOf,
                leaveBy:candidate.leaveBy??null,legs:candidate.legs,planInputs:inputs};
            const reason=existing?'已確認重新核對的交通方案':'已保存交通候選';
            const saved=existing?.status==='candidate'
                ? {...evidence,history:[...evidence.history.slice(-99),{state:'candidate',at:Math.max(now,evidence.history.at(-1).at),reason}]}
                : moveJourney(evidence,'candidate',{now,reason});
            if(!validJourney(saved))throw new Error('候選格式不完整');
            if(existing)data.journeys[data.journeys.indexOf(existing)]=saved;
            else data.journeys.push(saved);
            ctx.ui.journeyId=saved.id;ctx.ui.lensHandoff=null;
        },'已保存交通候選'));
    }
    const shown=latest.filter(row=>tabOf(row.status)===tab);
    const section=node('section',null,parent,'journey-form');
    node('h3','新增行程',section);
    const {form,finish}=formFor(section,'儲存行程',async values=>{
        const event=eventFor(ctx.data,calendar?.eventId);
        const row=newJourney({
            id:newId(),origin:values.get('origin').trim(),destination:values.get('destination').trim(),
            depart:Date.parse(values.get('depart')+'+08:00'),deadline:Date.parse(values.get('deadline')+'+08:00'),
            buffer:Number(values.get('buffer')),eventId:event?.id??null,eventVersion:eventFingerprint(event),
            stationId:places.find(item=>item.id===values.get('place'))?.station??null,placeId:values.get('place')||null
        });
        ctx.ui.journeyId=row.id;
        await ctx.change(data=>data.journeys.push(row),'行程草稿已保存');
    });
    stationInput(field(form,'出發地','origin',{required:true,value:calendar?.origin??ctx.data.profile.origin}));
    stationInput(field(form,'目的地','destination',{required:true,value:calendar?.destination??ctx.ui.journeyDestination??ctx.data.profile.destination}));
    ctx.ui.journeyDestination=null;
    field(form,'出發時間（臺灣）','depart',{type:'datetime-local',required:true,value:calendar?.depart??localDay()+'T10:00'});
    field(form,'抵達期限（臺灣）','deadline',{type:'datetime-local',required:true,value:calendar?.arrive??localDay()+'T13:00'});
    const extra=moreFields(form,'更多（轉乘緩衝、想停留的地方）');
    field(extra,'轉乘多留時間','buffer',{options:[0,5,10,15,20].map(n=>[n,n+' 分鐘']),value:ctx.data.profile.buffer});
    field(extra,'想停留的地方','place',{options:[['','尚未選擇'],...places.map(item=>[item.id,item.name])]});
    finish();
    form.classList.add('journey-steps');
    const list=node('section',null,parent,'journey-list');
    node('h3',{draft:'我的行程草稿',active:'規劃中的行程',done:'已完成的行程'}[tab],list);
    if(!shown.length)node('p',{draft:'還沒有草稿。填好上方四個欄位就能保存第一個行程。',active:'沒有規劃中的行程。在時間透鏡保存交通候選後會出現在這裡。',done:'完成或取消的行程會留在這裡。'}[tab],list,'node-note');
    for(const row of shown){
        const item=linkRow(list,row.origin+' → '+row.destination+(row.status==='draft'?'（草稿）':''),journeyLabels[row.status]+'・期限 '+format.format(row.deadline),()=>{ctx.ui.journeyId=row.id;ctx.redraw();},'journey-row');
        item.insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('pin')+'</span>');
    }
}
function detail(parent,ctx,row){
    const current=refreshJourney(row,eventFor(ctx.data,row.eventId),Date.now(),navigator.onLine);
    const panel=card(parent,row.origin+' → '+row.destination,journeyLabels[current.status],current.status==='warning'?'pink':'lime');
    node('p','出發 '+format.format(row.depart)+'・抵達期限 '+format.format(row.deadline),panel);
    node('p','轉乘多留 '+row.buffer+' 分鐘',panel,'node-note');
    node('p',current.source==='scheduled'?'班表查核有效至 '+format.format(current.validUntil)+'，出發前請重新核對':current.source==='live'?'交通證據有效至 '+format.format(current.validUntil):'人工行程・交通與預計抵達時間待確認',panel,'node-note');
    if(current.stationId)node('p','探索站點 '+(stations.find(item=>item.id===current.stationId)?.name??current.stationId),panel,'node-note');
    if(current.leaveBy&&['live','scheduled'].includes(current.source))node('p','最晚離開 '+format.format(current.leaveBy),panel);
    if(current.legs.length){
        const time=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
        RouteTimeline(panel,current.legs.map(leg=>({time:Number.isFinite(leg.depart)?time.format(leg.depart):null,kind:leg.mode,
            title:(leg.fromLabel??leg.from)+' → '+(leg.toLabel??leg.to)})));
    }
    if(current.visitIds.length)node('p','已連結 '+current.visitIds.length+' 筆定位打卡',panel,'node-note');
    if(current.reason&&current.reason!==journeyLabels[current.status])node('p',current.reason,panel,'node-note');
    if(current.review)action(panel,'解除行事曆關聯並重新確認',()=>ctx.change(data=>{
        const index=data.journeys.findIndex(item=>item.id===row.id);
        data.journeys[index]=reconfirmJourney(data.journeys[index],null);
    },'已撤回舊方案，請重新確認草稿'),'node-action');
    if(current.status==='draft'&&!current.review){
        const editor=sheetRow(panel,'調整時間與緩衝',{key:'journey-edit-'+row.id});
        const {form,finish}=formFor(editor,'更新草稿時間',values=>ctx.change(data=>{
            const index=data.journeys.findIndex(item=>item.id===row.id);
            const draft=data.journeys[index];
            if(!draft||draft.status!=='draft'||draft.review)throw new Error('此行程狀態已更新');
            const edited={...draft,depart:Date.parse(values.get('depart')+'+08:00'),
                deadline:Date.parse(values.get('deadline')+'+08:00'),buffer:Number(values.get('buffer')),
                history:[...draft.history.slice(-99),{state:'draft',at:Math.max(Date.now(),draft.history.at(-1).at),reason:'更新草稿時間'}]};
            if(!validJourney(edited))throw new Error('抵達期限須晚於出發');
            data.journeys[index]=edited;
        },'草稿時間已更新'));
        field(form,'出發時間（臺灣）','depart',{type:'datetime-local',value:asInput(row.depart),required:true});
        field(form,'抵達期限（臺灣）','deadline',{type:'datetime-local',value:asInput(row.deadline),required:true});
        field(form,'轉乘多留時間','buffer',{options:[0,5,10,15,20].map(n=>[n,n+' 分鐘']),value:row.buffer});
        finish();
    }
    guardianPanel(parent,{...ctx,stations},current,eventFor(ctx.data,row.eventId));
    const choices=availableJourneyStates(current);
    const group=node('div',null,panel,'journey-actions');
    const primary={draft:'confirmed',candidate:'confirmed',confirmed:'commuting',waiting:'commuting',
        commuting:'exploring',exploring:'completed',paused:'exploring',warning:'commuting',stopped:'replanning'};
    const titles={confirmed:'確認手動行程',waiting:'等候出發',commuting:'開始通勤',exploring:'開始探索',
        paused:'暫停探索',completed:'完成行程',replanning:'重新規劃',cancelled:'取消行程',stopped:'因資料不足停止'};
    const apply=(to,reason)=>ctx.change(data=>{
        const index=data.journeys.findIndex(item=>item.id===row.id);
        const fresh=refreshJourney(data.journeys[index],eventFor(data,row.eventId),Date.now(),navigator.onLine);
        data.journeys[index]=moveJourney(fresh,to,reason?{reason}:undefined);
        if(to==='completed')createJourneyMemory(data,data.journeys[index]);
    },to==='completed'?'已完成行程。印章需獨立定位打卡。':'行程狀態已更新');
    const askReason=to=>{
        const sheet=node('dialog',null,parent,'corridor-sheet');
        const heading=node('h3',titles[to],sheet);
        heading.id='journey-end-title';
        sheet.setAttribute('aria-labelledby',heading.id);
        const {form,finish}=formFor(sheet,titles[to],async values=>{
            const reason=values.get('reason').trim();
            if(!reason)throw new Error('請填寫行程結束原因');
            if(await apply(to,reason))sheet.close();
        });
        field(form,'結束原因','reason',{required:true,max:120,
            value:to==='completed'?'手動確認已完成':''});
        finish();
        action(sheet,'繼續行程',()=>sheet.close(),'node-text');
        sheet.addEventListener('close',()=>sheet.remove(),{once:true});
        sheet.showModal();
    };
    const ordered=[...choices].sort((left,right)=>Number(right===primary[current.status])-Number(left===primary[current.status]));
    for(const to of ordered){
        const sourceLabel={live:'確認交通候選',scheduled:'確認班表候選'};
        const label=to==='confirmed'&&sourceLabel[current.source]?sourceLabel[current.source]:titles[to]??journeyLabels[to];
        action(group,label,()=>['completed','cancelled'].includes(to)?askReason(to):apply(to),
            to===primary[current.status]?'node-action':'node-text');
    }
    if(current.status==='replanning'&&current.planInputs?.corridor){
        const recheck=confirmedStation=>{
            const event=eventFor(ctx.data,row.eventId);
            window.dispatchEvent(new CustomEvent('node:resume-journey',{detail:{row:current,depart:asInput(current.depart),
                deadline:asInput(current.deadline),confirmedStation,eventChanged:current.review&&eventFingerprint(event)!==current.eventVersion}}));
        };
        action(panel,'重新核對交通',()=>recheck());
        const {form,finish}=formFor(panel,'從目前車站重新規劃',values=>recheck(values.get('station')));
        const routeStations=[...new Set([current.origin,...(current.planInputs.stationIds??[])])];
        field(form,'我已抵達的車站','station',{options:routeStations.map(id=>[id,stations.find(item=>item.id===id)?.name??id])});
        finish();
    }else if(current.status==='replanning')action(panel,'開啟時間透鏡',()=>ctx.go('core-lens'));
    if(current.leaveBy&&['exploring','paused','warning'].includes(current.status)){
        const remaining=Math.max(0,Math.floor((current.leaveBy-Date.now())/60000));
        node('p',remaining?'距規劃的最晚離開時間約 '+remaining+' 分鐘':'已到規劃的最晚離開時間。請重新核對接駁。',panel);
    }
    node('p','App 需保持開啟才會提醒',panel,'node-note');
    if(current.status==='replanning')action(panel,'回到手動草稿',()=>ctx.change(data=>{
        const index=data.journeys.findIndex(item=>item.id===row.id);
        data.journeys[index]=reconfirmJourney(data.journeys[index],null);
    },'已回到手動草稿'),'node-text');
    if(current.status==='commuting'&&current.legs.some(leg=>leg.mode==='rail'))
        action(panel,'開啟車窗導覽',()=>{
            ctx.ui.guide={index:Math.max(0,stations.findIndex(station=>station.id===current.origin)),sim:false,reverse:false};
            ctx.go('core-window');
        },'node-text');
    if(['exploring','completed'].includes(current.status))action(panel,'開啟站點打卡',()=>{
        ctx.ui.checkinJourney=row.id;ctx.ui.checkStation=row.stationId??null;ctx.go('local-checkin');
    },'node-text');
    if(current.status==='completed'&&ctx.data.entries.some(entry=>entry.journeyId===row.id))
        action(panel,'查看旅行回憶',()=>ctx.go('local-journal'),'node-text');
    const audit=sheetRow(parent,'行程異動紀錄',{subtitle:current.history.length+' 筆',key:'journey-audit-'+row.id});
    for(const item of [...current.history].reverse())node('p',format.format(item.at)+' · '+journeyLabels[item.state]+' · '+item.reason,audit);
    const timer=setInterval(()=>{
        if(!parent.isConnected){clearInterval(timer);return;}
        if(refreshJourney(current,eventFor(ctx.data,row.eventId),Date.now(),navigator.onLine)!==current){
            clearInterval(timer);ctx.change(data=>refreshJourneys(data),'已重新核對行程狀態');
        }
    },15000);
    action(parent,'所有行程',()=>{ctx.ui.journeyId=null;ctx.redraw();},'node-text');
}
