import {enhancePicker} from '../local/picker.js';
import {nodeApi,settleClock} from '../core/api.js';
import {calendarPlanCurrent,withinCalendarPlan} from './handoff.js';
import {currentWeather} from '../core/context-evidence.js';
import {advisoryFor} from '../core/place-intelligence.js';
import {icon} from '../icons.js';
import {statePanel,withStateTimeout} from '../core/state-panel.js';
import {planAsset,planHeading,planTimeline} from './presentation.js';
import {planTrip} from './engine.js';
import {newId,localDay} from '../local/domain.js';
import {sampleScenario} from './scenario.js';
import {loadPlaceData} from '../repository.js';
import {PlaceThumbnail,glyph} from '../core/place-ui.js';

export const planningRoutes = ['plan','plan-results','plan-station','plan-place','plan-route','plan-active','plan-replan'];
const clock = new Intl.DateTimeFormat('zh-TW', {timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const daily = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
const time = value => value == null ? '待確認' : clock.format(value);
const minutes = value => Math.floor(value / 60);
const stationMatch=(corridor,text)=>{
    const name=text?.trim();
    const aliases={'台北車站':'taipei','中央大學':'ncu','國立中央大學':'ncu'};
    return corridor?.nodes.find(node=>node.kind!=='place'&&[node.id,node.name].includes(aliases[name]??name))?.id;
};
const boardingReasons={'not-dispatched':'尚未發車','stop-skipped':'交管期間不停靠','last-service-passed':'該站末班車已過','not-operating-today':'今日未營運','prediction-elapsed':'預估時刻已過，請重新查詢','null-estimate':'來源目前沒有有效預估','no-active-vehicle':'來源尚無有效營運車輛','missing-estimate-field':'來源未提供到站分鐘數'};
const modeNames = {rail:'台鐵',bus:'公車',bike:'YouBike',walk:'步行',wait:'候車／轉乘',visit:'探索停留'};

export function mountPlanning(onChange, preferences = () => ({})) {
    let corridors = {}, id, evidence, result, trip, selected, place, stop, active, controller, expiryTimer, available = false;
    let state = 'idle';
    let previousResult;
    let calculation = 0;
    let stationTab = 'stations', placeKind = '', placeStation = '', placeData = null, busOpen = false, busStops = null;
    const init = document.body.hasAttribute('data-planning') ? withStateTimeout(signal=>nodeApi('/api/corridors', {cache:'no-store',signal})).then(async response => {
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
        corridors = await response.json();
        id = Object.keys(corridors)[0];
        available = !!id;
        if (available) {
            onChange();
            refreshEvidence(id,daily.format(new Date()),{overview:'1'});
        }
    }).catch(() => {}) : fetch('assets/data/corridors.json').then(response=>response.ok?response.json():null).then(list=>{
        // Without the planning service the form still lists the corridor's stations; results stay 待確認.
        if(!list||id)return;
        corridors=list;id=Object.keys(list)[0];
        if(location.hash.startsWith('#plan'))onChange();
    }).catch(()=>{});
    const react = detail => window.dispatchEvent(new CustomEvent('node:companion',{detail}));
    function go(route) {
        if (location.hash === '#' + route) onChange();
        else location.hash = route;
    }
    function refreshEvidence(key, day, options={}) {
        controller?.abort();
        controller = new AbortController();
        const pending = controller;
        const deadline=setTimeout(()=>pending.abort(),10000);
        return nodeApi('/api/corridor-evidence?' + new URLSearchParams({id:key,date:day,...options}),
            {signal:pending.signal,cache:'no-store'}).then(async response => {
            if (!response.ok) throw new Error('API');
            const received = settleClock(await response.json());
            if (controller !== pending) return null;
            evidence = received;
            if(received.weather?.status==='ok'&&received.weather.precipitation>0)react('rain');
            if(received.weather?.status==='ok'&&received.weather.weatherCode===0)react('sun');
            return received;
        }).catch(() => {
            if (controller === pending) evidence = null;
            return null;
        }).finally(() => { clearTimeout(deadline);if (controller === pending && location.hash !== '#plan') onChange(); });
    }
    function el(tag, text, parent) {
        const node = document.createElement(tag);
        if (text != null) node.textContent = text;
        if (parent) parent.append(node);
        return node;
    }
    function button(parent, label, click) {
        const node = el('button',label,parent);
        node.className = 'dark';
        node.type = 'button';
        node.addEventListener('click',click);
        return node;
    }
    function status(parent, text) {
        const node = el('p',text,parent);
        node.className = 'plan-state';
        node.setAttribute('role','status');
        return node;
    }
    const current = () => corridors[id];
    // Names for the demo scenario when no corridor is loaded. Never show a raw node id.
    const demoNames={taipei:'臺北車站',yingge:'鶯歌車站',zhongli:'中壢車站',ncu:'國立中央大學',ceramics:'鶯歌陶瓷博物館'};
    const label = node => current()?.nodes.find(n=>n.id===node)?.name ?? demoNames[node] ?? '站名待確認';
    function form(host) {
        if (!current()) {
            if(!document.body.hasAttribute('data-planning')){
                const note=status(host,'目前連不上行程服務，下面只是示意，不能用來搭車。');
                note.classList.add('plan-demo-warning');
                const links=el('p',null,host);links.className='plan-official-links';
                for(const [text,href] of [['臺鐵官方網站','https://www.railway.gov.tw/'],['高鐵官方網站','https://www.thsrc.com.tw/']]){
                    const a=el('a',text,links);a.href=href;a.target='_blank';a.rel='noopener';
                }
                return;
            }
            const notice=status(host,'正在載入行程設定…');
            init.then(() => {
                if (!current() && notice.isConnected) notice.textContent='行程服務暫時無法連線';
            });
            return;
        }
        if(!document.body.hasAttribute('data-planning')){
            const note=status(host,'目前連不上行程服務，算出來的結果會標「待確認」，不能用來搭車。');
            note.classList.add('plan-demo-warning');
            const links=el('p',null,host);links.className='plan-official-links';
            for(const [text,href] of [['臺鐵官方網站','https://www.railway.gov.tw/'],['高鐵官方網站','https://www.thsrc.com.tw/']]){
                const a=el('a',text,links);a.href=href;a.target='_blank';a.rel='noopener';
            }
        }
        const form = el('form',null,host);
        function field(title, name, options, initial, type='datetime-local') {
            const wrapper = el('label',null,form);
            wrapper.className = 'plan-field';
            wrapper.dataset.field = name;
            const caption = el('span',title,wrapper);
            caption.className = 'plan-field-label';
            const shell = el('span',null,wrapper);
            shell.className = 'plan-field-control';
            planAsset(shell,'icon-'+({maxWalk:'walk',maxFare:'rail'}[name]??name),'plan-field-icon');
            const control = el(options ? 'select' : 'input',null,shell);
            control.name = name;
            control.required = (!options && type!=='number') || Boolean(options && options.every(([value]) => value !== ''));
            if (options) for (const [key,text] of options) {
                const option = el('option',text,control);
                option.value = key;
            } else control.type = type;
            if(type==='number'){control.min='0';control.max='100000';control.inputMode='numeric';}
            control.value = initial;
            enhancePicker(control,title);
            return control;
        }
        const corridor = field('路線','corridor',Object.entries(corridors).map(([k,v])=>[k,v.name]),id);
        const preferred = preferences();
        const calendarPlan=preferred.calendarPlan;
        const match = text => stationMatch(current(),text);
        const choices = current().nodes.filter(n=>n.kind!=='place').map(n=>[n.id,n.name]);
        field('出發地','origin',choices,match(calendarPlan?.origin) ?? trip?.origin ?? match(preferred.origin) ?? current().defaults.origin);
        const destinations=calendarPlan?[['','請選擇對應站點'],...choices]:choices;
        const destination=field('目的地','destination',destinations,calendarPlan?(match(calendarPlan.destination)??''):
            trip?.destination??match(preferred.destination)??current().defaults.destination);
        destination.required=true;
        const today = daily.format(new Date());
        field('出發時間','depart',null,calendarPlan?.depart ?? trip?.depart ?? `${today}T10:00`);
        field('幾點前要到','arrive',null,calendarPlan?.arrive ?? trip?.arrive ?? `${today}T13:00`);
        field('轉乘多留時間','buffer',[['0','0 分鐘'],['5','5 分鐘'],['10','10 分鐘'],['15','15 分鐘'],['20','20 分鐘']],trip?.buffer ?? String(preferred.buffer ?? 5));
        const railName=id==='thsr-ncu'?'高鐵':'臺鐵';
        field('交通方式','mode',[['rail,bus',railName+'、公車與步行'],['rail',railName+'與步行'],['bus','公車與步行'],['rail,bus,bike',railName+'、公車或 YouBike'],['bus,bike','公車或 YouBike']],trip?.mode ?? 'rail,bus');
        field('步行上限（公尺，選填）','maxWalk',null,trip?.maxWalk??'','number');
        field('交通預算（元，選填）','maxFare',null,trip?.maxFare??'','number');
        field('探索偏好','preference',[['','不限'],['文化','文化'],['戶外','戶外']],trip?.preference ?? '');
        field('指定探索點','preferredPlace',[['','不限'], ...current().venues.map(v=>[v.id,label(v.id)])],trip?.preferredPlace ?? '');
        if(calendarPlan){
            const detach=el('button','改為獨立規劃',form);
            detach.type='button';detach.className='node-text';
            detach.addEventListener('click',()=>{preferred.clearCalendarPlan();trip=null;onChange();});
        }
        if(calendarPlan?.destination&&!match(calendarPlan.destination))status(form,'行事曆地點未對應路廊站點，請先核對目的地。');
        const submit = el('button','計算可行行程',form);
        submit.className = 'dark plan-submit';
        const forward = el('span',' →',submit);
        forward.setAttribute('aria-hidden','true');
        submit.type = 'submit';
        corridor.addEventListener('change',()=> { id = corridor.value; trip = null; evidence = null; result = null; window.nodePlanningContext=null; onChange(); });
        const error = el('p',null,form);
        error.setAttribute('role','alert');
        form.addEventListener('input',()=>{error.textContent='';});
        form.addEventListener('submit',event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(form));
            if (values.origin===values.destination || values.depart>=values.arrive) {
                error.textContent = '出發和抵達的地方要不同，而且要到的時間要晚於出發時間。';
                return;
            }
            if(!calendarPlanCurrent(calendarPlan,preferred.events??[])||
                !withinCalendarPlan(calendarPlan,Date.parse(values.depart+'+08:00'),Date.parse(values.arrive+'+08:00'))){
                error.textContent='時間超出行事曆空檔，或行程已有異動。請回行事曆重新確認。';
                return;
            }
            const keep=trip?.calendarEventId===(calendarPlan?.eventId??null)&&['origin','destination','depart','arrive'].every(key=>trip[key]===values[key]);
            trip = {...values,id:keep?trip.id:newId(),calendarEventId:calendarPlan?.eventId??null,calendarPlan};
            active = null;
            clearTimeout(expiryTimer);
            calculate(false);
        });
    }
    async function calculate(replan,original=null) {
        if (!trip) { go('plan'); return; }
        state = 'loading';
        window.nodePlanningContext=null;
        previousResult=replan ? original??(result?.source!=='fixture'?result:null) : null;
        react('thinking');
        result = null;
        selected = null;
        go(replan ? 'plan-replan' : 'plan-results');
        const requestTrip = trip;
        const requestId = ++calculation;
        const day = trip.depart.slice(0,10);
        const loaded = await refreshEvidence(id,day,{origin:requestTrip.origin,destination:requestTrip.destination,...(replan?{guardian:'1'}:{}),...(requestTrip.mode.includes('bike')?{bike:'1'}:{})});
        if (requestTrip !== trip || requestId !== calculation) return;
        const now = Date.now();
        const request = {
            origin:active?.id ?? trip.origin,destination:trip.destination,
            departAt:Date.parse(trip.depart+'+08:00'),arriveBy:Date.parse(trip.arrive+'+08:00'),
            bufferSeconds:Number(trip.buffer)*60,modes:trip.mode.split(','),
            now,maxWalkMeters:trip.maxWalk?Number(trip.maxWalk):null,maxFare:trip.maxFare?Number(trip.maxFare):null,preferredPlace:active?.id ?? trip.preferredPlace,preference:trip.preference,
            activePlace:active?.id,remainingVisitSeconds:active ? Math.max(0,Math.ceil((active.leave-now)/1000)) : undefined,
            allowAlternatives:replan
        };
        if (loaded?.planning?.places) {
            const notices=preferences().announcementDrafts??[];
            const station=current().defaults.weather;
            const weather=currentWeather({...loaded.weather,station},{now,station});
            loaded.planning.places=loaded.planning.places.filter(place=>
                !advisoryFor(notices,{id:place.id,day}).blocks&&
                !(place.outdoor&&place.station===station&&weather?.rain==='rain'&&day===localDay(now)));
            if(weather&&day===localDay(now))loaded.planning.weatherByStation={[station]:weather};
        }
        const calendarOK=calendarPlanCurrent(requestTrip.calendarPlan,preferences().events??[]);
        result = planTrip(request,calendarOK&&!loaded?.planning?.archive?loaded?.planning:null);
        result.journeyId=requestTrip.id;
        window.nodePlanningContext = calendarOK?{journeyId:requestTrip.id,trip:requestTrip,stationIds:current().nodes.filter(node=>node.kind==='rail'&&node.id!==request.destination).map(node=>node.id),request,evidence:loaded?.planning,weather:loaded?.weather?{...loaded.weather,station:current().defaults.weather}:null,result}:null;
        if(['unknown','infeasible'].includes(result.status))react('traffic');
        else react('idle');
        state = 'ready';
        if(Number.isFinite(result.validUntil)&&result.validUntil>Date.now()){
            clearTimeout(expiryTimer);
            expiryTimer=setTimeout(()=>onChange(),result.validUntil-Date.now());
        }
        onChange();
    }
    window.addEventListener('node:resume-journey',async event=>{
        const {row,depart,deadline,eventChanged,confirmedStation}=event.detail;
        await init;
        if(!corridors[row.planInputs.corridor])return;
        id=row.planInputs.corridor;
        const rail=corridors[id].nodes.find(node=>node.id===confirmedStation&&node.kind==='rail'&&node.id!==row.destination);
        trip={...row.planInputs,id:row.id,origin:rail?.id??row.origin,destination:row.destination,
            depart,arrive:deadline,buffer:String(row.buffer),calendarEventId:row.eventId,
            calendarPlan:row.eventId?{eventId:row.eventId,eventVersion:row.eventVersion,depart,arrive:deadline}:null};
        active=null;result=null;evidence=null;
        if(eventChanged){go('local-calendar');return;}
        const arrival=row.legs.at(-1)?.arrive;
        const original=Number.isFinite(arrival)&&Number.isFinite(row.validUntil)
            ? {source:row.source,asOf:row.asOf,validUntil:row.validUntil,baseline:{arrival},
                provider:[...new Set(row.legs.map(leg=>leg.provider).filter(Boolean))].join('・')}
            : {reason:row.reason};
        calculate(true,original);
    });
    function sample(host) {
        const control = button(host,'看示意範例（虛構班表）',() => {
            const day = '2026-11-30', at = clock => Date.parse(`${day}T${clock}:00+08:00`);
            result = planTrip({origin:'taipei',destination:'ncu',departAt:at('10:00'),now:at('10:00'),
                arriveBy:at('13:00'),bufferSeconds:300,modes:['rail','bus'],preferredPlace:'ceramics'},sampleScenario(day));
            result.journeyId='demo:'+newId();
            previousResult=null;
            state = 'ready';
            active = null;
            selected = null;
            clearTimeout(expiryTimer);
            go('plan-results');
        });
        control.className = 'plan-demo';
        const icon = planAsset(control,'icon-demo','plan-demo-icon');
        control.prepend(icon);
    }
    function drawRoutes(host, inline = false) {
        if (!current()) return;
        const coords = current().nodes;
        const walks = (evidence?.walks ?? []).filter(x=>x.status==='ok');
        const d = [...coords.map(n=>[n.lon,n.lat]),...walks.flatMap(x=>x.geometry.coordinates)];
        const minX = Math.min(...d.map(p=>p[0])), maxX = Math.max(...d.map(p=>p[0]));
        const minY = Math.min(...d.map(p=>p[1])), maxY = Math.max(...d.map(p=>p[1]));
        const x = longitude => 35+320*(longitude-minX)/Math.max(.001,maxX-minX);
        const y = latitude => 175-140*(latitude-minY)/Math.max(.001,maxY-minY);
        const svg = (name) => document.createElementNS('http://www.w3.org/2000/svg',name);
        const board = svg('svg');
        board.setAttribute('viewBox','0 0 390 210');
        board.setAttribute('role','img');
        board.setAttribute('aria-label','真實座標示意圖，顯示路廊站點及已取得的步行路線');
        board.classList.add('geo-board');
        for (const segment of walks) {
            const line = svg('polyline');
            line.setAttribute('points',segment.geometry.coordinates.map(([a,b])=>`${x(a)},${y(b)}`).join(' '));
            line.setAttribute('stroke','#ec4594');
            line.setAttribute('stroke-width','4');
            line.setAttribute('fill','none');
            board.append(line);
        }
        for (const node of coords) {
            const pin = svg('circle');
            pin.setAttribute('cx',x(node.lon));pin.setAttribute('cy',y(node.lat));pin.setAttribute('r',6);
            pin.setAttribute('fill',node.kind==='place'?'#f3469c':'#151739');
            const title=svg('title');title.textContent=node.name;pin.append(title);
            board.append(pin);
            const text=svg('text');
            const mapLabel = node.name.includes('（') ? node.name.split('（')[0] : node.name;
            text.textContent=mapLabel;
            text.setAttribute('x',Math.min(348,Math.max(42,x(node.lon))));
            // The adjacent 鶯歌 station and museum can share the same longitude at this scale.
            text.setAttribute('y',y(node.lat)+(node.kind==='place'?27:-11));
            text.setAttribute('text-anchor','middle');
            text.setAttribute('font-size','12');
            text.setAttribute('fill','#151739');
            board.append(text);
        }
        host.append(board);
        if (inline) return;
        el('p','地理座標與步行資料 © OpenStreetMap contributors；路由由 FOSSGIS 提供。圖中無即時交通線。',host);
        const osm = el('a','OpenStreetMap 資料授權',host);
        osm.href = 'https://www.openstreetmap.org/copyright';
    }
    const resultExpired=()=>result?.source!=='fixture'&&(!calendarPlanCurrent(trip?.calendarPlan,preferences().events??[])||!navigator.onLine||Number.isFinite(result?.validUntil)&&result.validUntil<=Date.now());
    function comparePlans(host){
        button(host,'查看重新規劃差異',()=>{
            const dialog=el('dialog',null,host);
            dialog.className='corridor-sheet node-local';
            const heading=el('h3','重新規劃差異',dialog);
            heading.id='plan-comparison-title';
            dialog.setAttribute('aria-labelledby',heading.id);
            for(const [title,value] of [['原方案',previousResult],['重新核對',result]]){
                const block=el('section',null,dialog);
                block.className='node-card purple';
                el('h4',title,block);
                const usable=navigator.onLine&&value?.baseline&&Number.isFinite(value.validUntil)&&value.validUntil>Date.now();
                if(!usable){
                    el('p',value?.baseline?'時刻已撤回，需重新核對。':value?.reason??'無可核對的時間。',block);
                }else{
                    el('p',`${value.source==='scheduled'?'班表計畫抵達':'預估抵達'} ${time(value.baseline.arrival)}`,block);
                    if(value.source==='scheduled')el('small',value.provider+'・班表推估',block);
                    if(Number.isFinite(value.asOf))el('small','查核時間 '+time(value.asOf)+'（臺灣）',block);
                }
            }
            el('p','這次重算結果需由你確認，已保存的行程不會自動改動。',dialog);
            const close=button(dialog,'關閉',()=>dialog.close());
            close.autofocus=true;
            dialog.addEventListener('close',()=>dialog.remove(),{once:true});
            dialog.showModal();
        });
    }
    function results(host) {
        if (state==='loading') {statePanel(host,{type:'loading',title:location.hash==='#plan-replan'?'正在更新行程規劃…':'正在計算你的可用時間…'});return;}
        if (!result) {status(host,'請先設定行程。');return;}
        if(resultExpired()){
            status(host,'交通資料離線或已過期，原班次與抵達時間已撤回。');
            if(trip&&navigator.onLine)button(host,'重新計算',()=>calculate(true));
            return;
        }
        const fixture = result.source==='fixture';
        if (fixture) status(host,'示意行程：以下時刻是測試資料，不是真實班次，不能用來搭車。').classList.add('plan-demo-warning');
        if(result.source==='scheduled'){
            const note=el('div',null,host);
            note.className='plan-result-note';
            if(result.estimatedTransfer){
                const art=el('img',null,note);
                art.src='assets/pottery-transparent.png';
                art.alt='';
            }
            status(note,result.estimatedTransfer
                ? '官方鐵路與公車班表・站間車程推估，另留 '+minutes(result.transportMarginSeconds)+' 分鐘接駁緩衝。'
                : (result.provider?.startsWith('TDX THSR')?'高鐵':'臺鐵')+'官方時刻表・即時到站待確認。');
            const last=result.lastService;
            const notes=[last&&'當天最後一班：'+(last.mode==='bus'?last.providerId+' 公車':last.providerId+' 次列車')+' '+time(last.depart)+'。',
                result.estimatedBoarding&&'132、133 經過中央大學的時間是推估，請提早到站牌等車。'].filter(Boolean);
            if(notes.length)status(host,notes.join(''));
        }
        if(!fixture&&result.source!=='scheduled'&&evidence?.railSection)
            status(host,(id==='thsr-ncu'?'高鐵':'臺鐵')+'區段有 '+evidence.railSection.trains+' 班已核對時刻，完整接駁證據不足，全程抵達時間待確認。');
        const rail=evidence?.transit?.feeds?.timetable;
        if(rail?.reason==='rate-limit'||rail?.reason==='cooldown'||rail?.reason==='local-budget')
            status(host,'交通來源暫時限流。請稍後重試。');
        if (!result.recommendations.length) status(host,result.reason ?? '無可行探索。');
        for(const candidate of result.recommendations) resultCard(host,candidate,fixture);
        if(result.baseline) resultCard(host,result.baseline,fixture,true);
        if(result.fallback)resultCard(host,result.fallback,fixture,true,'公車備案');
        if (!fixture && result.status==='unknown') {
            statePanel(host,{type:'transit_alert',mode:'banner',severity:'critical',details:[['來源','尚未取得有效交通資料'],['更新時間','待確認']]});
            if (evidence?.transit?.status==='needs-credentials') status(host,'目前無法核對臺鐵和公車的抵達及可停留時間。');
            else status(host,'目前無完整且有效的交通證據，請改用官方交通資訊確認。');
        }
        if(!fixture&&result.status==='unknown'&&evidence?.busTransfer)button(host,id==='thsr-ncu'?'看高鐵桃園接駁資訊':'看中壢接駁資訊',()=>go('plan-station'));
        if(location.hash==='#plan-replan'&&!fixture)comparePlans(host);
        if (trip) button(host,'重新計算',()=>calculate(true));
    }
    function resultCard(host, option, fixture, direct=false, heading){
        const card=el('article',null,host);
        card.className='plan-result-card';
        if(fixture){
            card.dataset.demo='true';
            el('p','示意・非真實班次',card).className='plan-demo-tag';
        }
        const hero=el('div',null,card);
        hero.className='plan-result-cover';
        hero.dataset.cover=option.id==='ceramics'?'ceramics':'rail';
        const title=el('h3',null,hero);
        title.insertAdjacentHTML('afterbegin',icon(direct?'train':'pin'));
        title.append(document.createTextNode(direct?(heading??'直接前往'):option.title));
        if(!direct)el('p','可停留 '+minutes(option.visitSeconds)+' 分鐘',hero);
        else el('p',label(trip?.destination??option.legs.at(-1)?.to),hero);

        const body=el('div',null,card);
        body.className='plan-result-card-body';
        const overview=el('dl',null,body);
        overview.className='design-itinerary-summary';
        for(const [name,value] of [['出發時間',time(option.legs[0]?.depart)],['抵達時間',time(option.arrival)],
            ...(!direct?[['可探索時間',minutes(option.visitSeconds)+' 分鐘'],['最晚離開',time(option.leaveBy)]]:[])]){
            const pair=el('div',null,overview);
            el('dt',name,pair);
            el('dd',value,pair);
        }
        if(option.metrics){
            const {walkMeters,waitSeconds,transfers}=option.metrics;
            const stats=el('ul',null,body);
            stats.className='plan-result-metrics';
            for(const [name,copy] of [['clock','候車 '+minutes(waitSeconds)+' 分'],['train','轉乘 '+transfers+' 次'],
                ['walk','步行 '+(walkMeters===null?'待確認':walkMeters+' 公尺')]]){
                const item=el('li',null,stats);
                item.innerHTML=icon(name);
                el('span',copy,item);
            }
        }
        const steps=el('ol',null,body);
        steps.className='plan-result-steps';
        const first=option.legs[0];
        function step(name,copy,when,kind){
            const row=el('li',null,steps);
            row.dataset.kind=kind;
            const marker=el('span',null,row);
            marker.className='plan-result-marker';
            marker.innerHTML=icon(name);
            el('span',copy,row);
            el('span',when,row).className='plan-result-time';
        }
        if(first)step('train',(first.fromLabel??label(first.from))+' 出發',time(first.depart),'start');
        for(const leg of option.legs){
            if(leg.mode==='wait')continue;
            const to=leg.toLabel??label(leg.to);
            if(leg.mode==='visit')step('pin',option.title+' 探索',time(leg.depart)+'–'+time(leg.arrive),'visit');
            else if(leg.mode==='walk')step('walk','步行至 '+to,minutes((leg.arrive-leg.depart)/1000)+' 分','walk');
            else step(['bus','bike'].includes(leg.mode)?leg.mode:'train',to+' 抵達',time(leg.arrive),'transit');
        }
        const arrival=el('p',null,body);
        arrival.className='plan-result-arrival';
        arrival.innerHTML=icon('flag');
        const total=first?minutes((option.arrival-first.depart)/1000):0;
        el('span',(result.source==='scheduled'?'班表計畫抵達 ':'原行程預計抵達 ')+time(option.arrival)+'｜全程約 '+total+' 分鐘',arrival);
        const hints=[];
        if(!direct&&option.leaveBy)hints.push('最晚離開 '+time(option.leaveBy));
        if(!direct&&option.risk==='elevated')hints.push('緩衝外餘裕較小或含延誤');
        if(option.legs.some(leg=>leg.mode==='bike'))hints.push('租借及空位可能變動，抵達車柱前請再確認');
        if(option.openState==='scheduled')hints.push('依場館例行開放時間，當日公告仍待核對');
        if(result.estimatedTransfer)hints.push('出發及接駁前請重新核對班次');
        if(option.metrics)hints.push('交通費 '+(option.metrics.fare===null?'待確認':option.metrics.fare+' 元'));
        if(hints.length)el('p',hints.join('・'),body).className='plan-result-hints';

        const actions=el('div',null,body);
        actions.className='plan-result-actions';
        button(actions,direct?(heading?'看公車備案':'看直接前往路線'):'探索路線詳情',()=>{
            selected=direct?{title:'直接前往',legs:option.legs}:option;
            go('plan-route');
        }).insertAdjacentHTML('afterbegin',icon('map'));
        if(!fixture&&option===(result.recommendations[0]??result.baseline))button(actions,'在行程守護保存候選',()=>go('core-journeys'))
            .insertAdjacentHTML('afterbegin',icon('task'));
    }
    // Station detail: a vertical line of the trip's stations, and a tab of illustrated places near them.
    const STATION_ART={taoyuan:'taoyuan-region',neili:'neili-region',zhongli:'zhongli-region'};
    const LINE_ART={'tour-attraction_376430000a_001423':'railway-warehouse','tour-attraction_376430000a_001424':'arts-77','tour-attraction_376430000a_000013':'jingfu-temple','tycg-attraction-2396':'literature-house'};
    const lineArt=(parent,name)=>{const img=el('img',null,parent);img.src='assets/taoyuan/line/'+name+'.webp';img.alt='';img.loading='lazy';return img;};
    const MAIN_STATIONS=['taoyuan','neili','zhongli','thsr-taoyuan'];
    const PLACE_KINDS=[['','全部'],['history','歷史'],['arts','藝文'],['park','公園']];
    const kindOf=type=>/鐵道|老屋|宮廟|古蹟/.test(type)?'history':/藝文|文學|美術|展覽/.test(type)?'arts':/公園|步道/.test(type)?'park':'';
    const shortName=name=>name.replace(/（.*?）/,'').replace(/車站$/,'');
    function stationRow(parent,node,{bus=false}={}){
        const row=el('button',null,parent);row.type='button';
        row.className='station-line-row'+(bus?' is-bus':'')+(stop?.id===node.id?' is-current':'');
        if(stop?.id===node.id)row.setAttribute('aria-current','true');
        if(bus)lineArt(row,'bus').className='station-line-bus';
        el('strong',bus?node.name.replace(/（.*?）/,''):shortName(node.name),row);
        const art=STATION_ART[node.id];
        if(art&&!bus)lineArt(row,art);
        if(!bus){const go=el('span',null,row);go.className='station-line-go';go.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 8h13M9.5 3l5 5-5 5"/></svg>';}
        if(bus){
            const more=el('span','沿途 12 站',row);more.className='station-bus-toggle';
            row.setAttribute('aria-expanded',String(busOpen));
            row.addEventListener('click',()=>{busOpen=!busOpen;onChange();});
        } else row.addEventListener('click',()=>{stop=node;placeStation=node.id;stationTab='places';onChange();});
        return row;
    }
    // Bus stops between 中壢 and 中央大學. Order and addresses are from the city's stop table; stories are unverified.
    function busStopList(parent){
        const box=el('div',null,parent);box.className='station-bus-stops';
        if(!busStops){
            el('p','正在載入沿途站點…',box).className='plan-state';
            fetch('assets/data/ncu-bus-stops.json').then(r=>r.ok?r.json():Promise.reject()).then(data=>{busStops=data;onChange();})
                .catch(()=>{busStops={stops:[],failed:true};onChange();});
            return;
        }
        if(busStops.failed){el('p','沿途站點暫時無法載入。',box).className='plan-state';return;}
        const head=el('p',null,box);head.className='station-bus-note';
        head.append(document.createTextNode(busStops.routes.join('、')+' 路・'+busStops.direction+'・'));
        const official=el('a','站序：桃園市公車站址表',head);official.href=busStops.stopSource;official.target='_blank';official.rel='noopener noreferrer';
        const list=el('ol',null,box);
        for(const item of busStops.stops){
            const li=el('li',null,list);
            // Stops without a matching source show only their name and picture.
            const detail=item.story?el('details',null,li):li;
            const summary=el(item.story?'summary':'div',null,detail);
            if(!item.story)summary.className='station-bus-plain';
            const img=el('img',null,summary);img.src=item.icon;img.alt='';img.loading='lazy';
            el('strong',item.name,summary);
            if(!item.story)continue;
            const body=el('div',null,detail);body.className='station-bus-story';
            el('p',item.story,body);
            if(item.nearby)el('p','周邊：'+item.nearby,body);
            if(item.check)el('p',(item.check.status==='partial'?'部分已核對':'待查證')+'：'+item.check.note+'（'+item.check.on.replaceAll('-','/')+' 查核）',body).className='station-bus-refs';
            if(item.sources.length){
                const refs=el('p',null,body);refs.className='station-bus-refs';
                refs.append(document.createTextNode('參考：'));
                item.sources.forEach((url,index)=>{
                    if(index)refs.append(document.createTextNode('、'));
                    const a=el('a',new URL(url).hostname.replace(/^www\./,''),refs);a.href=url;a.target='_blank';a.rel='noopener noreferrer';
                });
            }
        }
        const end=el('li',null,list);end.className='station-bus-end';
        el('strong','中央大學正門 → 中央大學警衛室',end);
        el('p',busStops.illustrationNote,box).className='station-bus-note';
    }
    function stationList(host,geo){
        const tabs=el('div',null,host);tabs.className='station-tabs';tabs.setAttribute('role','tablist');
        for(const [key,text] of [['stations','車站'],['places','附近景點']]){
            const tab=el('button',text,tabs);tab.type='button';tab.setAttribute('role','tab');
            tab.setAttribute('aria-selected',String(stationTab===key));
            tab.addEventListener('click',()=>{stationTab=key;if(key==='places')placeStation='';onChange();});
        }
        const nodes=current()?.nodes ?? [];
        const main=MAIN_STATIONS.map(key=>nodes.find(node=>node.id===key)).filter(Boolean);
        if(stationTab==='stations'){
            const line=el('div',null,host);line.className='station-line';
            for(const node of main)stationRow(line,node);
            for(const node of nodes.filter(node=>node.kind==='bus'))stationRow(line,node,{bus:true});
            if(busOpen&&nodes.some(node=>node.kind==='bus'))busStopList(line);
            const others=nodes.filter(node=>node.kind==='rail'&&!MAIN_STATIONS.includes(node.id));
            if(others.length){
                const more=el('details',null,host);more.className='station-more';
                if(stop&&others.some(node=>node.id===stop.id))more.open=true;
                el('summary','其他沿線車站',more);
                const list=el('div',null,more);list.className='station-more-list';
                for(const node of others)button(list,shortName(node.name),()=>{stop=node;onChange();});
            }
        } else {
            const stations=[...main.map(node=>node.id),...nodes.filter(node=>node.kind==='bus').map(node=>node.id)];
            if(!placeData){
                el('p','正在載入附近景點…',host).className='plan-state';
                loadPlaceData().then(data=>{placeData=data;onChange();}).catch(()=>{});
            } else {
                const rows=placeData.places.filter(row=>(placeStation?row.station===placeStation:stations.includes(row.station))&&row.art);
                if(placeStation){
                    const scope=el('div',null,host);scope.className='station-scope';
                    el('strong',shortName(nodes.find(node=>node.id===placeStation)?.name ?? '')+'站附近',scope);
                    button(scope,'看全部車站',()=>{placeStation='';onChange();}).className='node-text';
                }
                const chips=el('div',null,host);chips.className='station-kinds';
                for(const [key,text] of PLACE_KINDS){
                    const chip=el('button',text,chips);chip.type='button';chip.setAttribute('aria-pressed',String(placeKind===key));
                    chip.addEventListener('click',()=>{placeKind=key;onChange();});
                }
                const list=el('ul',null,host);list.className='station-places';
                const shown=rows.filter(row=>!placeKind||kindOf(row.type)===placeKind).sort((a,b)=>!LINE_ART[a.id]-!LINE_ART[b.id]);
                if(!shown.length)el('li','這個分類目前沒有核對過的景點。',list).className='station-places-empty';
                const stationName=key=>shortName(nodes.find(node=>node.id===key)?.name ?? '');
                for(const row of shown){
                    const item=el('li',null,list);
                    const open=el('button',null,item);open.type='button';open.className='station-place';
                    if(LINE_ART[row.id]){const thumb=el('span',null,open);thumb.className='station-place-line';lineArt(thumb,LINE_ART[row.id]);}
                    else PlaceThumbnail(open,{src:row.art});
                    const text=el('span',null,open);
                    el('strong',row.name,text);
                    el('small',row.type+'・'+stationName(row.station)+'站',text);
                    open.addEventListener('click',()=>preferences().openPlace?.(row.station,row.id));
                    preferences().bookmark?.(item,row);
                }
            }
        }
        const map=el('button',null,host);map.type='button';map.className='station-map-link';
        map.innerHTML=glyph('pin');map.append(document.createTextNode(geo.hidden?'查看地圖':'收起地圖'));
        map.setAttribute('aria-expanded','false');
        map.addEventListener('click',()=>{geo.hidden=!geo.hidden;map.setAttribute('aria-expanded',String(!geo.hidden));
            map.lastChild.textContent=geo.hidden?'查看地圖':'收起地圖';if(!geo.hidden)geo.scrollIntoView({block:'nearest'});});
    }
    function mapsLink(host,title,destination,mode,origin) {
        if(!destination||!Number.isFinite(destination.lat)||!Number.isFinite(destination.lon))return;
        const coords=node=>node.lat+','+node.lon;
        const query=mode==='search'?{api:'1',query:coords(destination)}
            :{api:'1',destination:coords(destination),travelmode:mode,...(origin?{origin:coords(origin)}:{})};
        const link=el('a',title,host);
        link.className='node-text';
        link.href='https://www.google.com/maps/'+(mode==='search'?'search':'dir')+'/?'+new URLSearchParams(query);
        link.target='_blank';link.rel='noopener noreferrer';
    }
    function publicSources(host) {
        const w=navigator.onLine ? evidence?.weather : null;
        if (w?.status==='ok') el('p',`${label(current().defaults.weather)}附近 ${w.temperature}°C，降水 ${w.precipitation} mm｜Open-Meteo 模型 ${w.observationTime}（${w.timezone}）`,host);
        else status(host,'目前無法確認氣象資料。');
        for (const v of current()?.venues ?? []) {
            const citation=el('a',`${label(v.id)}開放時間`,host);
            citation.href=v.source;
            el('p',v.weeklyHours+'。當日臨時營業狀態待確認。',host);
        }
    }
    function boardingPanel(bus){
        const targets=new Map();
        const message=el('p','按更新查看公車在上車站的到站預估。',bus);
        message.setAttribute('role','status');
        const controls=[];
        async function update(){
            if(!navigator.onLine){message.textContent='目前離線，無法查詢。';return;}
            controls.forEach(control=>{control.disabled=true;});
            for(const node of targets.values()){clearTimeout(node.timer);node.textContent='更新中…';}
            message.textContent='正在查詢 TDX…';
            try{
                const response=await withStateTimeout(signal=>nodeApi('/api/boarding-arrivals?'+new URLSearchParams({id}),{signal,cache:'no-store'}));
                const data=await response.json();
                if(!bus.isConnected)return;
                message.textContent=data.status==='ok'?'TDX 上車站預估・不含到校時間。':'目前無法取得預估，請稍後查詢。';
                for(const [key,node] of targets){
                    if(node.timer)clearTimeout(node.timer);
                    const value=data.arrivals?.find(row=>row.routeId===key);
                    if(value?.status==='ESTIMATED'&&value.validUntil>Date.now()&&navigator.onLine){
                        node.textContent='上車站預估 '+time(value.estimatedAt)+'・來源更新 '+time(value.sourceUpdated);
                        node.timer=setTimeout(()=>{node.textContent='預估已過期，請更新。';},value.validUntil-Date.now());
                    }else if(value?.reason==='not-dispatched'&&Number.isFinite(value.nextScheduledAt)&&value.validUntil>Date.now()){
                        node.textContent='尚未發車・來源所列下班 '+time(value.nextScheduledAt)+'（班表）';
                        node.timer=setTimeout(()=>{node.textContent='資料已過期，請更新。';},value.validUntil-Date.now());
                    }else node.textContent=value?.status==='STALE'?'來源資料已過期。':boardingReasons[value?.reason]??'目前沒有可顯示的上車站預估。';
                }
            }catch{
                message.textContent='無法連線至交通來源，請稍後查詢。';
                for(const node of targets.values())node.textContent='上車站預估待確認';
            }
            finally{controls.forEach(control=>{control.disabled=false;});}
        }
        const maps=el('a','用 Google 地圖查公車 ↗',bus);
        maps.className='node-text';
        maps.href='https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',
            origin:id==='thsr-ncu'?'高鐵桃園站':'臺鐵中壢車站',destination:'國立中央大學警衛室',travelmode:'transit'});
        maps.target='_blank';maps.rel='noopener noreferrer';
        return (tile,route)=>{
            const refresh=button(tile,'更新上車站預估',update);
            refresh.className='station-refresh';
            refresh.setAttribute('aria-label','更新上車站預估：'+route.name+' 路');
            refresh.insertAdjacentHTML('afterbegin',icon('clock'));
            controls.push(refresh);
            targets.set(route.routeId,el('p','上車站預估待查詢',tile));
            targets.get(route.routeId).className='station-eta';
        };
    }
    function render(host, page) {
        host.classList.add('plan-screen');
        if (page==='plan') {
            planHeading(host,'行程設定',{back:()=>go('home')});
            const controls=el('section',null,host);
            controls.className='plan-settings-content';
            form(controls);
            button(controls,'開啟時間透鏡',()=>go('core-lens')).classList.add('plan-lens-link');
            sample(controls);
            planAsset(host,'hills-settings','plan-hills');
            return;
        }
        if(page==='plan-results'||page==='plan-replan'){
            host.classList.add('plan-results-layout');
            const back=button(host,'返回',()=>go('plan'));
            back.classList.add('plan-back');
            back.setAttribute('aria-label','返回行程設定');
            back.insertAdjacentHTML('afterbegin','<span aria-hidden="true">‹</span>');
            const links=el('div',null,host);
            links.className='plan-result-links';
            for(const [copy,glyph,route] of [['行程設定','cal','plan'],['在時間透鏡比較','clock','core-lens'],
                ['依探索偏好排序','filter','core-recommend']]){
                button(links,copy,()=>go(route)).insertAdjacentHTML('afterbegin',icon(glyph));
            }
            const heading=el('div',null,host);
            heading.className='plan-result-heading';
            el('h2',page==='plan-replan'?'行程重新規劃提示':'推薦結果',heading);
            if(state==='ready'&&!resultExpired()&&result?.baseline){
                const source=el('span',null,heading);
                source.className='plan-result-badge';
                source.innerHTML=icon('train');
                source.append(document.createTextNode(result.source==='scheduled'?(result.estimatedTransfer?'依鐵路與公車班表':'依鐵路班表'):result.source==='fixture'?'示意路線':'依交通資料規劃'));
            }
            heading.after(links);
            results(host);return;
        }
        if(!['plan-route','plan-station'].includes(page))button(host,'行程設定',()=>go('plan'));
        if (page==='plan-station') {
            host.classList.add('station-detail');
            const title=el('div',null,host);title.className='station-heading';
            el('h2','站點詳情',title);
            button(title,'行程設定',()=>go('plan')).insertAdjacentHTML('afterbegin',icon('filter'));
            const geo=el('div',null,host);
            geo.hidden=true;
            drawRoutes(geo);
            if(evidence?.busTransfer){
                const bus=el('section',null,host);
                bus.className='station-transfer';
                const intro=el('section',null,bus);intro.className='station-transfer-intro';
                const heading=el('h3','中央大學接駁',intro);heading.insertAdjacentHTML('afterbegin',icon('bus'));
                el('p','已核對站序及轉乘步行。即時校園到站時間待確認。',intro);
                const tools=el('div',null,bus);tools.className='station-transfer-tools';
                const bindArrival=boardingPanel(tools);
                for(const route of [...evidence.busTransfer.routes].sort((a,b)=>Number(a.name)-Number(b.name))){
                    const tile=el('article',null,bus);
                    tile.className='station-bus-card';
                    const boarding=route.stops[0];
                    const transfer=evidence.busTransfer.transfers.find(item=>item.boardingStop===boarding.id)?.walk;
                    const campus=route.stops.find(item=>item.id===(route.campusStop??evidence.busTransfer.campusStop));
                    const routeTitle=el('h3',null,tile);
                    routeTitle.setAttribute('aria-label',route.name+' 路・往中央大學方向');
                    routeTitle.insertAdjacentHTML('afterbegin',icon('bus'));
                    el('span',route.name+' 路',routeTitle);
                    el('span','・往中央大學方向',routeTitle).className='station-direction';
                    const art=el('img',null,tile);art.alt='';art.src='assets/corridor-campus.png';art.className='station-bus-art';
                    el('p',boarding.name+' → '+(campus?.name??'中央大學'),tile);
                    if(transfer?.status==='ok')el('p',(id==='thsr-ncu'?'高鐵桃園站':'中壢車站')+'步行約 '+Math.ceil(transfer.seconds/60)+' 分・'+transfer.meters+' 公尺（路由估算）',tile);
                    el('small','TDX 站序・'+route.stops.length+' 站',tile);
                    bindArrival(tile,route);
                }
                bus.append(tools);
            }
            stationList(host,geo);
            if (stop && stationTab==='stations') {
                el('p',stop.name+'・即時班次待確認',host).className='station-picked';
                mapsLink(host,'查詢站點位置',stop,'search');
                mapsLink(host,'從目前位置前往',stop,'walking');
            }
            return;
        }
        if (page==='plan-place') {
            place ??= current()?.venues?.[0];
            el('h2',place ? label(place.id):'景點詳情',host);
            const venueNode=current()?.nodes.find(node=>node.id===place?.id);
            mapsLink(host,'查詢景點位置',venueNode,'search');
            mapsLink(host,'查看步行路線',venueNode,'walking',current()?.nodes.find(node=>node.id===place?.station));
            publicSources(host);
            for (const w of evidence?.walks ?? []) if (w.status==='ok' && [w.from,w.to].includes(place?.id)) {
                el('p',`${label(w.from)} → ${label(w.to)} 約 ${Math.ceil(w.seconds/60)} 分鐘・${w.meters} 公尺（步行路由估算）`,host);
            }
            return;
        }
        if (page==='plan-route') {
            planHeading(host,selected?.title ?? '探索路線詳情',{art:'route',back:()=>go('plan')});
            if(resultExpired())status(host,'資料離線或已過期，先返回行程設定重新核對。');
            else planTimeline(host,selected?.legs ?? [],{modeNames,time,label});
            const nodes=current()?.nodes??[];
            if(trip)mapsLink(host,'用 Google 地圖查看交通路線',nodes.find(node=>node.id===trip.destination),
                'transit',nodes.find(node=>node.id===trip.origin));
            if(result?.source==='scheduled')status(host,(result.estimatedTransfer?'官方鐵路與公車班表・站間車程推估・另留 5 分鐘接駁緩衝':(result.provider?.startsWith('TDX THSR')?'高鐵':'臺鐵')+'官方時刻表・表定時間，不是即時到站時間'));
            if (result?.source==='fixture') {
                const notice = el('aside',null,host);
                notice.className = 'plan-route-note';
                planAsset(notice,'rain-buddy','plan-note-art');
                el('p','示意班次，不能作為出行建議。',notice);
            }
            if (selected?.id && result?.source==='live' && !resultExpired()) button(host,'開始探索',()=>{
                active={id:selected.id,leave:selected.leave};
                react('idle');react('exploring');
                clearTimeout(expiryTimer);
                expiryTimer=setTimeout(()=>calculate(true),Math.max(0,Math.min(selected.leave,result.validUntil)-Date.now()));
                go('plan-active');
            });
            planAsset(host,'hills-route','plan-hills');
            return;
        }
        el('h2','探索進行中',host);
        if(active&&resultExpired())status(host,'交通資料已失效，請先重新核對。');
        else if (!active) status(host,'目前沒有已開始的可驗證探索。');
        else {
            status(host,`目前在 ${label(active.id)}。預定離開 ${time(active.leave)}。`);
            button(host,'我已超過停留時間／交通有變',()=>calculate(true));
        }
    }
    let homeLookup;
    async function recommendHome(window){
        await init;
        if(!available||!navigator.onLine||window.next.occurrence!==localDay()||!(window.freeMinutes>=15))return null;
        const profile=preferences();
        const corridor=corridors['taipei-ncu'];
        const match=text=>stationMatch(corridor,text);
        const origin=match(window.commute?.origin??profile.origin),destination=match(window.next.location);
        if(!origin)return {reason:'origin'};
        if(!destination||origin===destination)return null;
        const key=[window.next.occurrence,origin,destination].join('/');
        const started=Date.now();
        if(homeLookup?.key!==key||started-homeLookup.at>=300000){
            homeLookup={key,at:started,pending:withStateTimeout(async signal=>{
                const params=new URLSearchParams({id:'taipei-ncu',date:window.next.occurrence,origin,destination});
                const response=await nodeApi('/api/corridor-evidence?'+params,{signal,cache:'no-store'});
                return response.ok?settleClock(await response.json()):null;
            }).catch(()=>null)};
        }
        const loaded=await homeLookup.pending;
        const now=Date.now();
        if(!navigator.onLine||!loaded?.planning?.complete||loaded.planning.archive||now>=window.deadline)return null;
        const station=corridor.defaults.weather;
        const weather=currentWeather({...loaded.weather,station},{now,station});
        const places=(loaded.planning.places??[]).filter(place=>
            !advisoryFor(profile.announcementDrafts??[],{id:place.id,day:window.next.occurrence}).blocks&&
            !(place.outdoor&&weather?.rain==='rain'&&station===place.station));
        const request={origin,destination,now,departAt:Math.max(window.freeFrom,now),arriveBy:window.deadline,
            bufferSeconds:(profile.buffer??5)*60,modes:['rail','bus'],
            maxWalkMeters:profile.recommendation?.walkMeters??null,maxFare:profile.recommendation?.budget??null};
        const evidence={...loaded.planning,places};
        if(weather)evidence.weatherByStation={...evidence.weatherByStation,[station]:weather};
        return {weather,result:{...planTrip(request,evidence),arriveBy:request.arriveBy}};
    }
    function enhance(host,page){
        if(page!=='home'||!available||!navigator.onLine||evidence?.weather?.status!=='ok')return;
        const w=evidence.weather;
        const age=Date.now()-Date.parse(w.observationTime+'+08:00');
        if(!Number.isFinite(age)||age< -900000||age>2700000)return;
        const conditions=host.querySelector('.conditions');
        conditions.children[0].textContent=label(current().defaults.weather)+' '+w.temperature+'°C · '+w.observationTime.replace('T',' ');
    }
    return {render,enhance,recommendHome};
}
