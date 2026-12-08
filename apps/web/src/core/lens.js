import {withinCalendarPlan} from '../planning/handoff.js';
import {verifiedVisits} from './growth.js';
import {planTrip} from '../planning/engine.js';
import {sampleScenario} from '../planning/scenario.js';
import {node,action,card} from '../local/ui.js';

const day='2026-11-30';
const midnight=Date.parse(day+'T00:00:00+08:00');
const minute=60000;
const names={taipei:'臺北',yingge:'鶯歌',zhongli:'中壢',ncu:'中央大學'};
const groups={transport:'搭車',walk:'步行',wait:'候車／轉乘',visit:'探索',buffer:'緩衝',spare:'剩餘'};
const fmt=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const clock=value=>fmt.format(value);
export function timeBudget(legs,buffer,deadline) {
    const durations={transport:0,walk:0,wait:0,visit:0,buffer,spare:Math.max(0,(deadline-legs.at(-1).arrive)/minute-buffer)};
    for(const leg of legs)durations[Object.hasOwn(durations,leg.mode)?leg.mode:'transport']+=(leg.arrive-leg.depart)/minute;
    return durations;
}
export function lensResult(state,handoff) {
    const demo=state.demo;
    if(!demo&&(!handoff||handoff.evidence?.archive||globalThis.navigator?.onLine===false)) return {status:'unknown',reason:'尚未取得完整交通證據',recommendations:[]};
    const base=demo?Date.parse((state.date??day)+'T00:00:00+08:00'):Date.parse(handoff.trip.depart.slice(0,10)+'T00:00:00+08:00');
    const departAt=base+state.depart*minute;
    const arriveBy=base+state.arrive*minute;
    const request={origin:demo?state.resumeStation??state.origin??'taipei':'taipei',destination:demo?state.destination??'ncu':'ncu',modes:['rail','bus'],
        ...(!demo?handoff.request:{preference:state.preference}),departAt,arriveBy,now:demo?(state.now??departAt):Date.now(),bufferSeconds:state.buffer*60,minimumStaySeconds:state.minimumStaySeconds,
        ...(state.preferredPlace?{preferredPlace:state.preferredPlace}: {})};
    if(!demo&&!withinCalendarPlan(handoff.trip.calendarPlan,departAt,arriveBy))return {recommendations:[],status:'infeasible',reason:'選擇的時間超出行事曆空檔。'};
    if(arriveBy<=departAt)return {recommendations:[],status:'infeasible',reason:'抵達期限須晚於出發時間'};
    const evidence=demo?sampleScenario(state.date??day):handoff.evidence;
    if(demo){
        evidence.edges.push({from:'yingge',to:'demo-walk',mode:'walk',seconds:300},{from:'demo-walk',to:'yingge',mode:'walk',seconds:300});
        if(state.preferredPlace==='demo-ceramic-exhibit'){
            const venue=evidence.places[0];
            const eventId='demo-ceramic-exhibit';
            evidence.edges.push({from:venue.station,to:eventId,mode:'walk',seconds:480},{from:eventId,to:venue.station,mode:'walk',seconds:480});
            evidence.places.push({...venue,id:eventId,title:'鶯歌陶藝小展（示意）',open:base+10*60*minute,
                close:base+12*60*minute,minimumSeconds:900,desiredSeconds:1800,tags:['文化','展覽']});
        }
        evidence.places.push({...evidence.places[0],id:'demo-walk',title:'陶藝街區散步（示意）',minimumSeconds:600,desiredSeconds:1200,tags:['散步'],setting:'戶外',outdoor:true});
    }
    if(demo&&state.disruption==='網路中斷')return {...planTrip(request,null),arriveBy};
    if(demo&&state.disruption==='雨天')evidence.rain='rain';
    if(demo&&state.disruption==='陶博館公休'){
        for(const place of evidence.places.filter(row=>['ceramics','demo-ceramic-exhibit'].includes(row.id)))place.openState='closed';
    }
    if(demo&&state.disruption==='公車取消')evidence.edges.find(edge=>edge.id==='demo-bus-3').status='cancelled';
    if(demo&&state.disruption==='列車延誤'){
        for(const edge of evidence.edges.filter(edge=>edge.id==='demo-rail-2')){
            edge.depart+=20*minute;
            edge.arrive+=20*minute;
        }
    }
    const result=planTrip(request,demo||['live','scheduled'].includes(evidence?.source)?evidence:null);
    return {...result,request,arriveBy,journeyId:demo?state.journeyId??'demo:lens':handoff?.journeyId};
}
const toMinutes=s=>Number(s.slice(11,13))*60+Number(s.slice(14,16));
export function range(parent,label,value,{min,max,step=1},display,onInput){
    const wrap=node('label',null,parent,'core-slider');
    node('strong',label,wrap);
    const text=node('span',display(value),wrap);
    const input=node('input',null,wrap);input.type='range';input.min=min;input.max=max;input.step=step;input.value=value;
    input.setAttribute('aria-label',label);
    input.setAttribute('aria-valuetext',display(value));
    input.addEventListener('input',()=>{
        const n=Number(input.value);
        text.textContent=display(n);input.setAttribute('aria-valuetext',display(n));onInput(n);
    });
    return input;
}
export function lens(parent,ctx){
    const handoff=navigator.onLine?window.nodePlanningContext:null;
    const state=ctx.ui.lens??={demo:false,depart:600,arrive:780,buffer:ctx.data.profile.buffer};
    if(!state.demo&&handoff&&state.input!==handoff.trip){
        state.input=handoff.trip;state.depart=toMinutes(handoff.trip.depart);state.arrive=toMinutes(handoff.trip.arrive)+(handoff.trip.depart.slice(0,10)!==handoff.trip.arrive.slice(0,10)?1440:0);
        state.buffer=Number(handoff.trip.buffer);
    }
    const tab=node('div',null,parent,'core-segments');
    if(ctx.ui.demoWorkspace)action(tab,'示意工作區',()=>ctx.go('core-demo'),'node-text');
    for(const [demo,label] of (ctx.ui.demoWorkspace?[]:[[false,'交通規劃'],[true,'示意路線範圍']])){
        const button=action(tab,label,()=>{state.demo=demo;state.input=null;state.now=null;state.active=null;state.disruption=null;state.resumeStation=null;ctx.redraw();});
        button.setAttribute('aria-pressed',String(demo===state.demo));
    }
    node('p',state.demo?'虛構班表 · 臺北 → 鶯歌 → 中壢 → 中央大學':handoff?'使用最近一次行程設定，交通資料缺漏或過期時保留未知。':'先選路線範圍和日期。還沒取得可核對的交通資料時，不會顯示預計抵達時間。',parent,'node-note');
    if(state.minimumStaySeconds)node('p','所選景點至少停留 '+state.minimumStaySeconds/60+' 分鐘，須通過原行程期限。',parent,'node-note');
    if(state.demo){
        const schedule=card(parent,'示意行事曆・'+(state.eventTitle??'中央大學行程'),(state.routeTitle??'臺北車站 → 中央大學')+'・'+clock(midnight+state.arrive*minute)+' 前抵達','purple');
        node('p','示意空檔 '+clock(midnight+state.depart*minute)+'–'+clock(midnight+state.arrive*minute)+'。下方時間透鏡會扣除交通與緩衝。',schedule,'node-note');
    }
    if(!state.demo)action(parent,'開啟行程設定',()=>ctx.go('plan'),'node-text');
    const windowCard=card(parent,'可用時段',null,'lime');
    windowCard.classList.add('lens-window');
    const windowValue=node('strong',null,windowCard);
    windowValue.setAttribute('aria-live','polite');
    const controls=node('section',null,parent,'core-controls');
    const display=n=>(n>=1440?'翌日 ':'')+clock(midnight+n*minute);
    range(controls,'出發時間',state.depart,{min:0,max:1439},display,n=>{state.depart=n;update();});
    range(controls,'抵達期限',state.arrive,{min:0,max:2879},display,n=>{state.arrive=n;update();});
    range(controls,'轉乘多留時間',state.buffer,{min:0,max:60},n=>n+' 分',n=>{state.buffer=n;update();});
    const resultHost=node('section',null,parent,'core-results');
    function update(){
        const result=lensResult(state,handoff);
        windowValue.textContent=result.baseline?Math.max(0,state.arrive-state.depart)+' 分鐘':'待確認';
        resultHost.replaceChildren();
        if(!result.baseline){
            const status=card(resultHost,'可探索時間'+(result.status==='unknown'?'待確認':'不足'),result.reason,'purple');status.setAttribute('role','status');
            return;
        }
        if(result.source==='scheduled')node('p',(result.estimatedTransfer?'官方鐵路與公車班表・站間車程推估・另留 5 分鐘接駁緩衝':(result.provider?.startsWith('TDX THSR')?'高鐵':'臺鐵')+'官方時刻表・表定時間，不是即時到站時間'),resultHost,'node-note');
        const selected=result.recommendations.find(item=>item.id===state.selected)??result.recommendations[0];
        if(selected?.openState==='scheduled')node('p','依例行開放時間試算，請再核對公休與接駁。',resultHost,'node-note');
        const status=node('p',selected?'最多可停留 '+Math.floor(Math.max(...result.recommendations.map(p=>p.capacitySeconds))/60)+' 分鐘':result.reason,resultHost,'core-summary');status.setAttribute('role','status');
        const line=node('div',null,resultHost,'core-track');line.setAttribute('aria-label','路廊站序示意');
        const stations=[...new Set([result.baseline.legs[0].from,...result.baseline.legs.filter(leg=>leg.mode!=='wait').map(leg=>leg.to),...result.recommendations.map(item=>item.station)])];
        for(const station of stations){
            const items=result.recommendations.filter(p=>p.station===station);
            if(!items.length){node('span',names[station]??result.baseline.legs.find(leg=>leg.to===station&&leg.toLabel)?.toLabel??station,line);continue;}
            const button=action(line,names[station]??result.baseline.legs.find(leg=>leg.to===station&&leg.toLabel)?.toLabel??station,()=>{state.selected=items[0].id;update();},'core-stop');
            button.setAttribute('aria-pressed',String(station===selected?.station));
        }
        const list=node('div',null,resultHost,'core-choices');
        for(const item of result.recommendations){
            const button=action(list,item.title+'・可停 '+Math.floor(item.capacitySeconds/60)+' 分',()=>{state.selected=item.id;update();},'core-choice');
            button.dataset.option=item.id;
            button.setAttribute('aria-pressed',String(item.id===selected?.id));
        }
        const plan=selected??result.baseline;
        const budget=timeBudget(plan.legs,state.buffer+(result.transportMarginSeconds??0)/60,result.arriveBy);
        const panel=card(resultHost,selected?'探索方案時間分配':'直接前往時間分配',(result.source==='scheduled'?'班表計畫抵達 ':'預計抵達 ')+clock(plan.arrival)+(selected?'・最晚離開 '+clock(selected.leaveBy):''),'lime');
        const bar=node('div',null,panel,'core-budget');
        const total=Object.values(budget).reduce((sum,n)=>sum+n,0);
        const terms=node('dl',null,panel,'core-key');
        for(const [key,value] of Object.entries(budget)){
            if(!value)continue;
            const fill=node('span',null,bar,key);fill.style.flex=String(value/total);
            node('dt',groups[key],terms,key);node('dd',Math.round(value)+' 分',terms);
        }
        if(selected&&!state.demo&&['live','scheduled'].includes(result.source)&&selected.leaveBy>Date.now()){
            const seen=verifiedVisits(ctx.data);
            if(!seen.some(row=>row.station===selected.station)){
                node('p','順路任務 · 首次探索這一站。可依上方的最晚離開時間安排。',panel,'node-note');
            }else if(!seen.some(row=>row.place===selected.id)){
                node('p','順路任務 · 探索新的地方。可依上方的最晚離開時間安排。',panel,'node-note');
            }
        }
        if(selected)action(panel,'看探索路線',()=>ctx.go('core-lens-route'));
        if(!state.demo)action(panel,'送到行程守護',()=>sendToGuardian(ctx,handoff,result,plan));
    }
    update();
}
function sendToGuardian(ctx,handoff,result,candidate){
    ctx.ui.journeyId=null;
    ctx.ui.lensHandoff={original:handoff,plan:{...handoff,request:result.request,result},candidate};
    ctx.go('core-journeys');
}

export function lensRoute(parent,ctx){
    const state=ctx.ui.lens;
    const result=state?lensResult(state,window.nodePlanningContext):{recommendations:[],reason:'請先從時間透鏡選擇探索方案。'};
    const option=result.recommendations.find(item=>item.id===state?.selected)??result.recommendations[0];
    action(parent,'‹ 返回',()=>ctx.go('core-lens'),'node-action node-back').setAttribute('aria-label','返回時間透鏡');
    if(!option){card(parent,'目前沒有可用探索方案',result.reason,'purple');return;}
    node('p',state.demo?'示意班表・不代表實際交通':'最近一次行程規劃的有效證據',parent,'node-note');
    const route=card(parent,option.title,'最晚離開 '+clock(option.leaveBy),'pink');
    const steps=node('ol',null,route,'core-steps');
    for(const leg of option.legs)node('li',clock(leg.depart)+'–'+clock(leg.arrive)+'　'+(groups[leg.mode]??groups.transport)+'　'+(leg.toLabel??names[leg.to]??(leg.to===option.id?option.title:leg.to)),steps);
    if(!state.demo){action(parent,'送到行程守護',()=>sendToGuardian(ctx,window.nodePlanningContext,result,option));return;}
    action(parent,'試用行程守護',()=>{state.active=option;ctx.go('core-lens-active');});
}
export function lensActive(parent,ctx){
    const state=ctx.ui.lens;
    if(!state?.demo||!state.active){card(parent,'沒有進行中的示意探索','請先從時間透鏡選擇探索方案。','purple');action(parent,'時間透鏡',()=>ctx.go('core-lens'));return;}
    const now=state.now??state.active.visitStarts;
    const evaluation=lensResult({...state,now,resumeStation:state.active.station},null);
    const late=now>=state.active.leaveBy;
    const panel=card(parent,late?'請結束停留':'探索進行中','模擬時間 '+clock(now)+'・離開上限 '+clock(state.active.leaveBy),late?'pink':'lime');
    node('p',evaluation.baseline?'照模擬班表可在 '+clock(evaluation.baseline.arrival)+' 抵達目的地':evaluation.reason,panel,'node-note');
    action(panel,'模擬經過 10 分鐘',()=>{state.now=now+10*minute;ctx.redraw();});
    const clockControls=node('div',null,panel,'p3-actions');
    action(clockControls,state.running?'暫停時鐘':'加速時鐘',()=>{
        state.running=!state.running;ctx.redraw();
    },'node-text');
    if(state.running){
        setTimeout(()=>{
            if(!panel.isConnected||!state.running)return;
            state.now=now+5*minute;
            if(state.now>=state.active.leaveBy)state.running=false;
            ctx.redraw();
        },1000);
    }
    action(clockControls,'下一個事件',()=>{
        const upcoming=[state.active.leaveBy,...state.active.legs.flatMap(leg=>[leg.depart,leg.arrive])]
            .filter(at=>at>now).sort((a,b)=>a-b)[0];
        state.now=upcoming??now+minute;
        state.running=false;ctx.redraw();
    },'node-text');
    action(clockControls,'重設時鐘',()=>{state.now=null;state.running=false;ctx.redraw();},'node-text');
    const events=node('div',null,panel,'p3-actions');
    for(const label of ['列車延誤','錯過班次','公車取消','陶博館公休','雨天','剩餘時間不足','網路中斷','原定景點無法造訪','行事曆提前','定位失敗']){
        action(events,'模擬'+label,()=>{
            state.disruption=label==='原定景點無法造訪'?'陶博館公休':label;
            state.running=false;
            state.resumeStation=state.active.station;
            state.now=now;
            if(label==='行事曆提前')state.arrive=Math.max(state.depart+1,state.arrive-30);
            if(label==='定位失敗')state.locationFailed=true;
            if(label==='錯過班次')state.now=state.active.leaveBy+15*minute;
            if(label==='剩餘時間不足')state.now=Date.parse((state.date??day)+'T00:00:00+08:00')+(state.arrive-10)*minute;
            ctx.go('core-lens');
        },'node-text');
    }
    if(late)action(panel,'重新檢查直達方案',()=>ctx.go('core-lens'));
    if(state.locationFailed)action(panel,'重新演練定位',()=>{state.locationFailed=false;ctx.redraw();},'node-text');
    if(!late&&!state.locationFailed)action(panel,'完成示意打卡',()=>{
        state.demoStamp=state.active.station;
        if(ctx.ui.demoWorkspace)ctx.ui.demoWorkspace.stamp=state.active.station;
        ctx.redraw();
    },'node-text');
    if(state.demoStamp){
        const passport=card(parent,'示意護照 · 已解鎖站點印章',
            (names[state.demoStamp]??state.demoStamp)+'印章・此成果只存在本次展示。','purple');
        const pictures=node('div',null,passport,'demo-prizes');
        for(const [src,alt] of state.demoStamp==='yingge'?[['stamp-0','示意鶯歌印章'],['station-pottery','示意小城市陶器']]:[]){
            const img=node('img',null,pictures);
            img.src='assets/'+src+'.png';img.alt=alt;
        }
    }
    if(ctx.ui.demoWorkspace)action(panel,'查看示意護照與小城市',()=>{state.running=false;ctx.go('core-demo');},'node-text');
    action(panel,'結束示意探索',()=>{state.active=null;state.now=null;state.disruption=null;state.resumeStation=null;state.demoStamp=null;ctx.go('core-lens');},'node-text');
    node('p','示意守護 · 不使用背景定位，也不寫入打卡紀錄。',parent,'node-note');
}
