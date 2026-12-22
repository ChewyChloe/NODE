import {withinCalendarPlan} from '../planning/handoff.js';
import {verifiedVisits} from './growth.js';
import {planTrip} from '../planning/engine.js';
import {sampleScenario} from '../planning/scenario.js';
import {node,action,card} from '../local/ui.js';
import {StatusTiles,RouteTimeline,glyph,linkRow} from './place-ui.js';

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
    if(!demo&&!withinCalendarPlan(handoff.trip.calendarPlan,departAt,arriveBy))return {recommendations:[],status:'infeasible',reason:'選擇的時間超出行事曆空檔'};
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
function stepper(parent,label,value,{min,max,step},onChange){
    const wrap=node('div',null,parent,'lens-stepper');
    const name=node('strong',label,wrap);name.id='stepper-'+label.length+'-'+min;
    const box=node('div',null,wrap,'lens-stepper-box');box.setAttribute('role','group');box.setAttribute('aria-labelledby',name.id);
    let current=value;
    const show=node('output',current+' 分',null);
    const set=n=>{current=Math.min(max,Math.max(min,n));show.textContent=current+' 分';less.disabled=current<=min;more.disabled=current>=max;onChange(current);};
    const less=action(box,'',()=>set(current-step),'place-round');less.innerHTML=glyph('minus');less.setAttribute('aria-label','減少'+step+' 分鐘');
    box.append(show);show.setAttribute('aria-live','polite');
    const more=action(box,'',()=>set(current+step),'place-round');more.innerHTML=glyph('plus');more.setAttribute('aria-label','增加'+step+' 分鐘');
    less.disabled=current<=min;more.disabled=current>=max;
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
    const tab=node('div',null,parent,'core-segments place-pills');
    tab.hidden=!state.demo&&!ctx.ui.demoWorkspace;
    if(ctx.ui.demoWorkspace)action(tab,'示意工作區',()=>ctx.go('core-demo'),'node-text');
    for(const [demo,label] of (ctx.ui.demoWorkspace?[]:[[false,'交通規劃'],[true,'示意路線範圍']])){
        const button=action(tab,label,()=>{state.demo=demo;state.input=null;state.now=null;state.active=null;state.disruption=null;state.resumeStation=null;ctx.redraw();});
        button.setAttribute('aria-pressed',String(demo===state.demo));
    }
    // Trips are entered in one place, 行程 › 排行程. Without a computed trip there is nothing here to adjust.
    if(!state.demo&&!handoff&&!ctx.ui.demoWorkspace){
        const box=node('section',null,parent,'lens-notice');box.setAttribute('role','status');
        const title=node('strong',null,box);title.innerHTML=glyph('info');title.append('先排一個行程');
        node('p','算出行程後，可以在這裡調整時間，看空檔能去哪。',box);
        action(parent,'排行程',()=>ctx.go('plan'),'node-action');
        linkRow(parent,'看示意路線範圍','虛構班表',()=>{state.demo=true;ctx.redraw();});
        return;
    }
    let transitValue,exploreValue,windowValue,transitBox,exploreBox;
    StatusTiles(parent,[
        {icon:'train',label:'交通規劃',value:null,live:true,ref:(v,b)=>{transitValue=v;transitBox=b;}},
        {icon:'walk',label:'可用探索',value:null,live:true,ref:(v,b)=>{exploreValue=v;exploreBox=b;}}
    ]).classList.add('is-joined');
    if(!state.demo&&handoff)node('p','沿用上次行程設定・缺漏資料顯示待確認',parent,'node-note');
    if(state.minimumStaySeconds)node('p','所選景點至少停留 '+state.minimumStaySeconds/60+' 分鐘',parent,'node-note');
    if(state.demo){
        const schedule=card(parent,state.routeTitle??'臺北車站 → 中央大學',null,'purple');
        const figures=node('ul',null,schedule,'trip-stats');
        for(const [name,value,caption] of [['clock',clock(midnight+state.depart*minute)+'–'+clock(midnight+state.arrive*minute),'空檔'],['flag',clock(midnight+state.arrive*minute),'最晚抵達']]){
            const item=node('li',null,figures);item.innerHTML=glyph(name);node('b',value,item);node('small',caption,item);
        }
    }
    const controls=node('section',null,parent,'core-controls lens-panel');
    const head=node('div',null,controls,'lens-panel-head');
    node('h3','時間設定',head);
    windowValue=node('span',null,head,'lens-window-value');
    const display=n=>(n>=1440?'翌日 ':'')+clock(midnight+n*minute);
    range(controls,'出發時間',state.depart,{min:0,max:1439},display,n=>{state.depart=n;update();});
    range(controls,'抵達期限',state.arrive,{min:0,max:2879},display,n=>{state.arrive=n;update();});
    stepper(controls,'轉乘多留時間',state.buffer,{min:0,max:60,step:5},n=>{state.buffer=n;update();});
    const resultHost=node('section',null,parent,'core-results');
    function update(){
        const result=lensResult(state,handoff);
        windowValue.textContent=result.baseline?'時間窗 '+Math.max(0,state.arrive-state.depart)+' 分鐘':'';
        transitValue.textContent=result.baseline?(result.source==='scheduled'?'班表推估':state.demo?'示意班表':'已取得'):result.status==='unknown'?'待確認':'不可行';
        exploreValue.textContent=result.baseline?(result.recommendations.length?result.recommendations.length+' 個選項':'時間不足'):'待確認';
        transitBox.classList.toggle('is-pending',!result.baseline);exploreBox.classList.toggle('is-pending',!result.recommendations.length);
        checkButton.hidden=Boolean(result.baseline);
        resultHost.replaceChildren();
        if(!result.baseline){
            const box=node('section',null,resultHost,'lens-notice');box.setAttribute('role','status');
            const title=node('strong',null,box);title.innerHTML=glyph('info');title.append(result.status==='unknown'?'還算不出空檔':'這段時間不夠');
            const why=result.status==='unknown'?(handoff?'班表或即時資料查不到，請稍後再試':''):result.reason;
            if(why)node('p',why,box);
            return;
        }
        if(result.source==='scheduled')node('p',(result.estimatedTransfer?'官方班表・車程為推估・另留 5 分鐘接駁緩衝':(result.provider?.startsWith('TDX THSR')?'高鐵':'臺鐵')+'官方時刻表・非即時到站時間'),resultHost,'node-note');
        const selected=result.recommendations.find(item=>item.id===state.selected)??result.recommendations[0];
        if(selected?.openState==='scheduled')node('p','依例行開放時間，公休與接駁待核對',resultHost,'node-note');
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
            const button=action(list,item.title.replace('（示意）','')+'・'+Math.floor(item.capacitySeconds/60)+' 分',()=>{state.selected=item.id;update();},'core-choice');
            button.dataset.option=item.id;
            button.setAttribute('aria-pressed',String(item.id===selected?.id));
        }
        const plan=selected??result.baseline;
        const budget=timeBudget(plan.legs,state.buffer+(result.transportMarginSeconds??0)/60,result.arriveBy);
        const panel=card(resultHost,selected?'探索方案':'直接前往',null,'lime');
        const figures=node('ul',null,panel,'trip-stats');
        for(const [name,value,caption] of [['flag',clock(plan.arrival),result.source==='scheduled'?'表定抵達':'預計抵達'],...(selected?[['clock',clock(selected.leaveBy),'最晚離開']]:[])]){
            const item=node('li',null,figures);item.innerHTML=glyph(name);node('b',value,item);node('small',caption,item);
        }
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
                node('p','順路任務 · 首次探索這一站',panel,'node-note');
            }else if(!seen.some(row=>row.place===selected.id)){
                node('p','順路任務 · 探索新的地方',panel,'node-note');
            }
        }
        if(selected)action(panel,'看探索路線',()=>ctx.go('core-lens-route'));
        if(!state.demo)action(panel,'送到行程守護',()=>sendToGuardian(ctx,handoff,result,plan));
    }
    const checkButton=action(parent,'',()=>{
        // A real check: with a trip set up, re-read the newest evidence; without one, the trip setup is the next step.
        if(!handoff&&!state.demo){ctx.go('plan');return;}
        ctx.redraw();
    },'node-primary lens-check');
    checkButton.innerHTML=glyph('search')+'<span>檢查可用選項</span>';
    if(!state.demo&&!ctx.ui.demoWorkspace){
        const more=node('div',null,parent,'lens-more');
        linkRow(more,handoff?'重新設定行程':'設定出發地與目的地','',()=>ctx.go('plan'));
        linkRow(more,'改看示意路線範圍','虛構班表',()=>{state.demo=true;ctx.redraw();});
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
    const result=state?lensResult(state,window.nodePlanningContext):{recommendations:[],reason:'請先從時間透鏡選擇探索方案'};
    const option=result.recommendations.find(item=>item.id===state?.selected)??result.recommendations[0];
    if(option&&state.demo)node('p','示意班表・不代表實際交通',parent,'page-lead');
    if(!option){
        const art=node('div',null,parent,'route-empty-art');art.setAttribute('aria-hidden','true');
        art.innerHTML=glyph('train')+'<i></i><i></i><i></i>'+glyph('pin');
        node('h3','沒有探索方案',parent,'route-empty-title');
        node('p',result.reason??'尚未取得完整交通證據',parent,'node-note');
        const next=node('section',null,parent,'route-next');
        linkRow(next,'調整時間或出發／到達地','',()=>ctx.go('plan')).insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('pencil')+'</span>');
        linkRow(next,'重新檢查交通資訊','',()=>ctx.go('core-lens')).insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('refresh')+'</span>');
        return;
    }
    const route=node('section',null,parent,'route-card');
    node('h3',option.title,route);
    node('p','最晚離開 '+clock(option.leaveBy)+'・可停留 '+Math.floor(option.capacitySeconds/60)+' 分',route,'route-card-meta');
    RouteTimeline(route,option.legs.map(leg=>({time:clock(leg.depart)+'–'+clock(leg.arrive),kind:leg.mode,
        title:(groups[leg.mode]??groups.transport),sub:'到 '+(leg.toLabel??names[leg.to]??(leg.to===option.id?option.title:leg.to))})));
    if(!state.demo){action(parent,'送到行程守護',()=>sendToGuardian(ctx,window.nodePlanningContext,result,option),'node-primary');return;}
    action(parent,'試用行程守護',()=>{state.active=option;ctx.go('core-lens-active');},'node-primary');
}
export function lensActive(parent,ctx,drawBuddy){
    const state=ctx.ui.lens;
    if(!state?.demo||!state.active){
        const status=node('section',null,parent,'guard-status');
        const mark=node('span',null,status,'guard-status-icon');mark.innerHTML=glyph('flag');
        const text=node('span',null,status);node('small','行程狀態',text);node('strong','尚未開始探索',text);
        StatusTiles(parent,[
            {icon:'clock',label:'安全緩衝',value:Number.isFinite(state?.buffer??ctx.data.profile.buffer)?(state?.buffer??ctx.data.profile.buffer)+' 分':null},
            {icon:'train',label:'建議出發時間',value:null}
        ]);
        const buddy=node('section',null,parent,'guard-buddy');
        const holder=node('div',null,buddy,'guard-buddy-art');
        drawBuddy?.(holder);
        node('p','到時間透鏡檢查選項',buddy,'guard-bubble');
        const go=action(parent,'',()=>ctx.go('core-lens'),'node-primary');
        go.innerHTML=glyph('clock')+'<span>前往時間透鏡</span>'+glyph('chevron');
        return;
    }
    const now=state.now??state.active.visitStarts;
    const evaluation=lensResult({...state,now,resumeStation:state.active.station},null);
    const late=now>=state.active.leaveBy;
    const status=node('section',null,parent,'guard-status'+(late?' is-late':' is-active'));
    const mark=node('span',null,status,'guard-status-icon');mark.innerHTML=glyph(late?'clock':'flag');
    const text=node('span',null,status);node('small','行程狀態・示意',text);node('strong',late?'請結束停留':'探索進行中',text);
    StatusTiles(parent,[
        {icon:'clock',label:'模擬時間',value:clock(now)},
        {icon:'flag',label:'最晚離開',value:clock(state.active.leaveBy),tone:late?'alert':''}
    ]);
    RouteTimeline(parent,state.active.legs.map(leg=>({time:clock(leg.depart),kind:leg.mode,title:(groups[leg.mode]??groups.transport),
        sub:'到 '+(leg.toLabel??names[leg.to]??(leg.to===state.active.id?state.active.title:leg.to))})),{label:'示意行程時間軸'});
    const panel=node('section',null,parent,'guard-controls');
    node('h3','演練控制',panel);
    node('p',evaluation.baseline?'照模擬班表 '+clock(evaluation.baseline.arrival)+' 抵達':evaluation.reason,panel,'node-note');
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
            (names[state.demoStamp]??state.demoStamp)+'印章・僅限本次展示','purple');
        const pictures=node('div',null,passport,'demo-prizes');
        for(const [src,alt] of state.demoStamp==='yingge'?[['stamp-0','示意鶯歌印章'],['station-pottery','示意小城市陶器']]:[]){
            const img=node('img',null,pictures);
            img.src='assets/'+src+'.png';img.alt=alt;
        }
    }
    if(ctx.ui.demoWorkspace)action(panel,'查看示意護照與小城市',()=>{state.running=false;ctx.go('core-demo');},'node-text');
    action(panel,'結束示意探索',()=>{state.active=null;state.now=null;state.disruption=null;state.resumeStation=null;state.demoStamp=null;ctx.go('core-lens');},'node-text');
    node('p','示意守護 · 不用背景定位、不寫入打卡紀錄',parent,'node-note');
}
