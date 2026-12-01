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
    if(!demo&&!handoff) return {status:'unknown',reason:'尚未取得完整交通證據',recommendations:[]};
    const base=demo?midnight:Date.parse(handoff.trip.depart.slice(0,10)+'T00:00:00+08:00');
    const departAt=base+state.depart*minute;
    const arriveBy=base+state.arrive*minute;
    const request={origin:'taipei',destination:'ncu',modes:['rail','bus'],
        ...(!demo?handoff.request:{}),departAt,arriveBy,now:demo?(state.now??departAt):Date.now(),bufferSeconds:state.buffer*60,minimumStaySeconds:state.minimumStaySeconds,
        ...(state.preferredPlace?{preferredPlace:state.preferredPlace}: {})};
    if(arriveBy<=departAt)return {recommendations:[],status:'infeasible',reason:'抵達期限須晚於出發時間'};
    const evidence=demo?sampleScenario(day):handoff.evidence;
    if(demo){
        evidence.edges.push({from:'yingge',to:'demo-walk',mode:'walk',seconds:300},{from:'demo-walk',to:'yingge',mode:'walk',seconds:300});
        evidence.places.push({...evidence.places[0],id:'demo-walk',title:'陶藝街區散步（示意）',minimumSeconds:600,desiredSeconds:1200,tags:['散步'],setting:'戶外'});
    }
    const result=planTrip(request,demo||evidence?.source==='live'?evidence:null);
    return {...result,arriveBy};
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
    const handoff=window.nodePlanningContext;
    const state=ctx.ui.lens??={demo:false,depart:600,arrive:780,buffer:ctx.data.profile.buffer};
    if(!state.demo&&handoff&&state.input!==handoff.trip){
        state.input=handoff.trip;state.depart=toMinutes(handoff.trip.depart);state.arrive=toMinutes(handoff.trip.arrive)+(handoff.trip.depart.slice(0,10)!==handoff.trip.arrive.slice(0,10)?1440:0);
        state.buffer=Number(handoff.trip.buffer);
    }
    const tab=node('div',null,parent,'core-segments');
    for(const [demo,label] of [[false,'交通規劃'],[true,'示意路廊']]){
        const button=action(tab,label,()=>{state.demo=demo;state.input=null;state.now=null;state.active=null;ctx.redraw();});
        button.setAttribute('aria-pressed',String(demo===state.demo));
    }
    node('p',state.demo?'虛構班表 · 臺北 → 鶯歌 → 中壢 → 中央大學':handoff?'使用最近一次行程設定，交通資料缺漏或過期時保留未知。':'先設定路廊與日期。未取得交通證據時不顯示 ETA。',parent,'node-note');
    if(state.minimumStaySeconds)node('p','所選景點至少停留 '+state.minimumStaySeconds/60+' 分鐘，須通過原行程期限。',parent,'node-note');
    if(!state.demo)action(parent,'開啟行程設定',()=>ctx.go('plan'),'node-text');
    const controls=node('section',null,parent,'core-controls');
    const display=n=>(n>=1440?'翌日 ':'')+clock(midnight+n*minute);
    range(controls,'出發時間',state.depart,{min:0,max:1439},display,n=>{state.depart=n;update();});
    range(controls,'抵達期限',state.arrive,{min:0,max:2879},display,n=>{state.arrive=n;update();});
    range(controls,'安全緩衝',state.buffer,{min:0,max:60},n=>n+' 分',n=>{state.buffer=n;update();});
    const resultHost=node('section',null,parent,'core-results');
    function update(){
        const result=lensResult(state,handoff);
        resultHost.replaceChildren();
        if(!result.baseline){
            const status=card(resultHost,'可探索時間'+(result.status==='unknown'?'待確認':'不足'),result.reason,'purple');status.setAttribute('role','status');
            return;
        }
        const selected=result.recommendations.find(item=>item.id===state.selected)??result.recommendations[0];
        const status=node('p',selected?'最多可停留 '+Math.floor(Math.max(...result.recommendations.map(p=>p.capacitySeconds))/60)+' 分鐘':result.reason,resultHost,'core-summary');status.setAttribute('role','status');
        const line=node('div',null,resultHost,'core-track');line.setAttribute('aria-label','路廊站序示意');
        const stations=[...new Set([result.baseline.legs[0].from,...result.baseline.legs.filter(leg=>leg.mode!=='wait').map(leg=>leg.to),...result.recommendations.map(item=>item.station)])];
        for(const station of stations){
            const items=result.recommendations.filter(p=>p.station===station);
            if(!items.length){node('span',names[station]??station,line);continue;}
            const button=action(line,names[station]??station,()=>{state.selected=items[0].id;update();},'core-stop');
            button.setAttribute('aria-pressed',String(station===selected?.station));
        }
        const list=node('div',null,resultHost,'core-choices');
        for(const item of result.recommendations){
            const button=action(list,item.title+'・可停 '+Math.floor(item.capacitySeconds/60)+' 分',()=>{state.selected=item.id;update();},'core-choice');
            button.dataset.option=item.id;
            button.setAttribute('aria-pressed',String(item.id===selected?.id));
        }
        const plan=selected??result.baseline;
        const budget=timeBudget(plan.legs,state.buffer,result.arriveBy);
        const panel=card(resultHost,selected?'探索方案時間分配':'直接前往時間分配','預計抵達 '+clock(plan.arrival)+(selected?'・最晚離開 '+clock(selected.leaveBy):''),'lime');
        const bar=node('div',null,panel,'core-budget');
        const total=Object.values(budget).reduce((sum,n)=>sum+n,0);
        const terms=node('dl',null,panel,'core-key');
        for(const [key,value] of Object.entries(budget)){
            if(!value)continue;
            const fill=node('span',null,bar,key);fill.style.flex=String(value/total);
            node('dt',groups[key],terms,key);node('dd',Math.round(value)+' 分',terms);
        }
        if(selected)action(panel,'看探索路線',()=>ctx.go('core-lens-route'));
        if(selected&&!state.demo)action(panel,'回到行程守護',()=>ctx.go('plan-results'),'node-text');
    }
    update();
}
export function lensRoute(parent,ctx){
    const state=ctx.ui.lens;
    const result=lensResult(state??{},window.nodePlanningContext);
    const option=result.recommendations.find(item=>item.id===state?.selected)??result.recommendations[0];
    action(parent,'‹ 時間透鏡',()=>ctx.go('core-lens'),'node-text');
    if(!option){card(parent,'目前沒有可用探索方案',result.reason,'purple');return;}
    node('p',state.demo?'示意班表・不代表實際交通':'最近一次行程規劃的有效證據',parent,'node-note');
    const route=card(parent,option.title,'最晚離開 '+clock(option.leaveBy),'pink');
    const steps=node('ol',null,route,'core-steps');
    for(const leg of option.legs)node('li',clock(leg.depart)+'–'+clock(leg.arrive)+'　'+(groups[leg.mode]??groups.transport)+'　'+(names[leg.to]??(leg.to===option.id?option.title:leg.to)),steps);
    if(!state.demo){action(parent,'查看既有行程結果',()=>ctx.go('plan-results'));return;}
    action(parent,'試用行程守護',()=>{state.active=option;ctx.go('core-lens-active');});
}
export function lensActive(parent,ctx){
    const state=ctx.ui.lens;
    if(!state?.demo||!state.active){card(parent,'沒有進行中的示意探索','請先從時間透鏡選擇探索方案。','purple');action(parent,'時間透鏡',()=>ctx.go('core-lens'));return;}
    const now=state.now??state.active.visitStarts;
    const late=now>=state.active.leaveBy;
    const panel=card(parent,late?'請結束停留':'探索進行中','模擬時間 '+clock(now)+'・離開上限 '+clock(state.active.leaveBy),late?'pink':'lime');
    action(panel,'模擬經過 10 分鐘',()=>{state.now=now+10*minute;ctx.redraw();});
    if(late)action(panel,'重新檢查直達方案',()=>ctx.go('core-lens'));
    action(panel,'結束示意探索',()=>{state.active=null;state.now=null;ctx.go('core-lens');},'node-text');
    node('p','示意守護 · 不使用背景定位，也不寫入打卡紀錄。',parent,'node-note');
}
