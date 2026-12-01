import {statePanel,withStateTimeout} from '../core/state-panel.js';
import {planAsset,planHeading,planTimeline} from './presentation.js';
import {planTrip} from './engine.js';
import {sampleScenario} from './scenario.js';

export const planningRoutes = ['plan','plan-results','plan-station','plan-place','plan-route','plan-active','plan-replan'];
const clock = new Intl.DateTimeFormat('zh-TW', {timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const daily = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
const time = value => value == null ? '待確認' : clock.format(value);
const minutes = value => Math.floor(value / 60);
const modeNames = {rail:'台鐵',bus:'公車',walk:'步行',wait:'候車／轉乘',visit:'探索停留'};

export function mountPlanning(onChange, preferences = () => ({})) {
    let corridors = {}, id, evidence, result, trip, selected, place, stop, active, controller, expiryTimer, available = false;
    let state = 'idle';
    let calculation = 0;
    const init = document.body.hasAttribute('data-planning') ? withStateTimeout(signal=>fetch('/api/corridors', {cache:'no-store',signal})).then(async response => {
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return;
        corridors = await response.json();
        id = Object.keys(corridors)[0];
        available = !!id;
        if (available) {
            onChange();
            refreshEvidence(id,daily.format(new Date()));
        }
    }).catch(() => {}) : Promise.resolve();
    const react = detail => window.dispatchEvent(new CustomEvent('node:companion',{detail}));
    function go(route) {
        if (location.hash === '#' + route) onChange();
        else location.hash = route;
    }
    function refreshEvidence(key, day) {
        controller?.abort();
        controller = new AbortController();
        const pending = controller;
        const deadline=setTimeout(()=>pending.abort(),10000);
        return fetch('/api/corridor-evidence?' + new URLSearchParams({id:key,date:day}),
            {signal:pending.signal,cache:'no-store'}).then(async response => {
            if (!response.ok) throw new Error('API');
            const received = await response.json();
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
    }
    const current = () => corridors[id];
    const label = node => current()?.nodes.find(n=>n.id===node)?.name ?? node;
    function form(host) {
        if (!current()) {
            status(host,'正在檢查規劃服務。使用 P2 伺服器才能讀取路廊與來源。');
            init.then(() => { if (!current() && host.isConnected) status(host,'行程服務未連線，請從 P2 伺服器開啟。'); });
            return;
        }
        const form = el('form',null,host);
        function field(title, name, options, initial) {
            const wrapper = el('label',null,form);
            wrapper.className = 'plan-field';
            wrapper.dataset.field = name;
            const caption = el('span',title,wrapper);
            caption.className = 'plan-field-label';
            const shell = el('span',null,wrapper);
            shell.className = 'plan-field-control';
            planAsset(shell,'icon-'+name,'plan-field-icon');
            const control = el(options ? 'select' : 'input',null,shell);
            control.name = name;
            control.required = !options || options.every(([value]) => value !== '');
            if (options) for (const [key,text] of options) {
                const option = el('option',text,control);
                option.value = key;
            } else control.type = 'datetime-local';
            control.value = initial;
            return control;
        }
        const corridor = field('驗證路廊','corridor',Object.entries(corridors).map(([k,v])=>[k,v.name]),id);
        const preferred = preferences();
        const calendarPlan=preferred.calendarPlan;
        const match = text => current().nodes.find(n=>n.kind!=='place'&&n.name===text)?.id;
        const choices = current().nodes.filter(n=>n.kind!=='place').map(n=>[n.id,n.name]);
        field('出發地','origin',choices,match(calendarPlan?.origin) ?? trip?.origin ?? match(preferred.origin) ?? current().defaults.origin);
        const destinations=calendarPlan?[['','請選擇對應站點'],...choices]:choices;
        const destination=field('目的地','destination',destinations,calendarPlan?(match(calendarPlan.destination)??''):
            trip?.destination??match(preferred.destination)??current().defaults.destination);
        destination.required=true;
        const today = daily.format(new Date());
        field('出發時間（臺灣時間）','depart',null,calendarPlan?.depart ?? trip?.depart ?? `${today}T10:00`);
        field('最晚抵達（臺灣時間）','arrive',null,calendarPlan?.arrive ?? trip?.arrive ?? `${today}T13:00`);
        field('安全緩衝','buffer',[['0','0 分鐘'],['5','5 分鐘'],['10','10 分鐘'],['15','15 分鐘'],['20','20 分鐘']],trip?.buffer ?? String(preferred.buffer ?? 5));
        field('交通方式','mode',[['rail,bus','台鐵、公車與步行'],['rail','台鐵與步行'],['bus','公車與步行']],trip?.mode ?? 'rail,bus');
        field('探索偏好','preference',[['','不限'],['文化','文化'],['戶外','戶外']],trip?.preference ?? '');
        field('指定探索點','preferredPlace',[['','不限'], ...current().venues.map(v=>[v.id,label(v.id)])],trip?.preferredPlace ?? '');
        if(calendarPlan?.destination&&!match(calendarPlan.destination))status(form,'行事曆地點未對應路廊站點，請先核對目的地。');
        const submit = el('button','計算可行行程',form);
        submit.className = 'dark plan-submit';
        const forward = el('span',' →',submit);
        forward.setAttribute('aria-hidden','true');
        submit.type = 'submit';
        corridor.addEventListener('change',()=> { id = corridor.value; trip = null; evidence = null; result = null; onChange(); });
        const error = el('p',null,form);
        error.setAttribute('role','alert');
        form.addEventListener('input',()=>{error.textContent='';});
        form.addEventListener('submit',event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(form));
            if (values.origin===values.destination || values.depart>=values.arrive) {
                error.textContent = '起訖點須不同，且最晚抵達須晚於出發。';
                return;
            }
            trip = values;
            active = null;
            clearTimeout(expiryTimer);
            calculate(false);
        });
    }
    async function calculate(replan) {
        if (!trip) { go('plan'); return; }
        state = 'loading';
        react('thinking');
        result = null;
        selected = null;
        go(replan ? 'plan-replan' : 'plan-results');
        const requestTrip = trip;
        const requestId = ++calculation;
        const day = trip.depart.slice(0,10);
        const loaded = await refreshEvidence(id,day);
        if (requestTrip !== trip || requestId !== calculation) return;
        const now = Date.now();
        const request = {
            origin:active?.id ?? trip.origin,destination:trip.destination,
            departAt:Date.parse(trip.depart+'+08:00'),arriveBy:Date.parse(trip.arrive+'+08:00'),
            bufferSeconds:Number(trip.buffer)*60,modes:trip.mode.split(','),
            now,preferredPlace:active?.id ?? trip.preferredPlace,preference:trip.preference,
            activePlace:active?.id,remainingVisitSeconds:active ? Math.max(0,Math.ceil((active.leave-now)/1000)) : undefined,
            allowAlternatives:replan
        };
        result = planTrip(request,loaded?.planning);
        if (!replan) window.nodePlanningContext = {trip:requestTrip,request,evidence:loaded?.planning,result};
        if(['unknown','infeasible'].includes(result.status))react('traffic');
        else react('idle');
        state = 'ready';
        onChange();
    }
    function sample(host) {
        const control = button(host,'執行示意驗證（不代表即時班次）',() => {
            const day = '2026-11-30', at = clock => Date.parse(`${day}T${clock}:00+08:00`);
            result = planTrip({origin:'taipei',destination:'ncu',departAt:at('10:00'),now:at('10:00'),
                arriveBy:at('13:00'),bufferSeconds:300,modes:['rail','bus'],preferredPlace:'ceramics'},sampleScenario(day));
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
    function results(host) {
        if (state==='loading') {statePanel(host,{type:'loading',title:location.hash==='#plan-replan'?'正在更新行程規劃…':'正在計算你的可用時間…'});return;}
        if (!result) {status(host,'請先設定行程。');return;}
        const fixture = result.source==='fixture';
        if (fixture) status(host,'示意驗證・以下為測試時刻');
        if (result.baseline) el('p',`原行程預計抵達 ${time(result.baseline.arrival)}｜${minutes(result.baseline.durationSeconds)} 分鐘`,host);
        if (!result.recommendations.length) status(host,result.reason ?? '無可行探索。');
        for (const candidate of result.recommendations) {
            const card = el('article',null,host);
            el('h3',candidate.title,card);
            el('p',`可停留 ${minutes(candidate.visitSeconds)} 分鐘｜最晚離開 ${time(candidate.leaveBy)}｜抵達 ${time(candidate.arrival)}`,card);
            el('p',candidate.risk==='elevated'?'緩衝外餘裕較小或含延誤':'目前未見加重風險',card);
            button(card,'探索路線詳情',()=>{selected=candidate;go('plan-route');});
        }
        if (result.baseline) button(host,'看直接前往路線',()=>{selected={title:'直接前往',legs:result.baseline.legs};go('plan-route');});
        if (!fixture && result.status==='unknown') {
            statePanel(host,{type:'transit_alert',mode:'banner',severity:'critical',details:[['來源','尚未取得有效交通資料'],['更新時間','待確認']]});
            if (evidence?.transit?.status==='needs-credentials') status(host,'真實台鐵與公車驗收暫緩（BLOCKED）。目前無法確認 ETA 或可探索時間。');
            else status(host,'目前無完整且有效的交通證據，請改用官方交通資訊確認。');
        }
        if (trip) button(host,'重新計算',()=>calculate(true));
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
    function render(host, page) {
        host.classList.add('plan-screen');
        if (page==='plan') {
            planHeading(host,'行程設定',{back:()=>go('home')});
            form(host);
            button(host,'開啟時間透鏡',()=>go('core-lens'));
            sample(host);
            planAsset(host,'hills-settings','plan-hills');
            return;
        }
        if (page!=='plan-route') button(host,'行程設定',()=>go('plan'));
        if(page==='plan-results'){
            button(host,'在時間透鏡比較',()=>go('core-lens'));
            button(host,'依探索偏好排序',()=>go('core-recommend'));
        }
        if (page==='plan-results' || page==='plan-replan') {
            el('h2',page==='plan-replan'?'行程重新規劃提示':'推薦結果',host);
            results(host);return;
        }
        if (page==='plan-station') {
            el('h2','站點詳情',host);
            button(host,'瀏覽實際地理路廊',()=>go('core-local-places'));
            drawRoutes(host);
            for (const node of current()?.nodes ?? []) if (node.kind!=='place') {
                button(host,node.name,()=>{stop=node;onChange();});
            }
            if (stop) el('p',`${stop.name} · ${stop.lat.toFixed(5)}, ${stop.lon.toFixed(5)} · 即時班次待確認`,host);
            for (const v of current()?.venues ?? []) button(host,label(v.id),()=>{place=v;go('plan-place');});
            return;
        }
        if (page==='plan-place') {
            place ??= current()?.venues?.[0];
            el('h2',place ? label(place.id):'景點詳情',host);
            publicSources(host);
            for (const w of evidence?.walks ?? []) if (w.status==='ok' && [w.from,w.to].includes(place?.id)) {
                el('p',`${label(w.from)} → ${label(w.to)} 約 ${Math.ceil(w.seconds/60)} 分鐘・${w.meters} 公尺（步行路由估算）`,host);
            }
            return;
        }
        if (page==='plan-route') {
            planHeading(host,selected?.title ?? '探索路線詳情',{art:'route',back:()=>go('plan')});
            planTimeline(host,selected?.legs ?? [],{modeNames,time,label});
            if (result?.source==='fixture') {
                const notice = el('aside',null,host);
                notice.className = 'plan-route-note';
                planAsset(notice,'rain-buddy','plan-note-art');
                el('p','示意班次，不能作為出行建議。',notice);
            }
            if (selected?.id && result?.source==='live' && result.validUntil > Date.now()) button(host,'開始探索',()=>{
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
        if (!active) status(host,'目前沒有已開始的可驗證探索。');
        else {
            status(host,`目前在 ${label(active.id)}。預定離開 ${time(active.leave)}。`);
            button(host,'我已超過停留時間／交通有變',()=>calculate(true));
        }
    }
    const wAvailable = () => navigator.onLine && evidence?.weather?.status==='ok';
    function enhance(host, page) {
        if (!available || !['home','map','explore'].includes(page)) return;
        if (page==='home' || page==='explore') {
            const poster = host.querySelector('.poster');
            if (poster) {
                const plan = result?.source === 'live' ? result.recommendations[0] : null;
                poster.querySelector('h2').textContent = plan?.title ?? '待確認';
                poster.querySelector('b').textContent = page==='home'?'今日推薦節點':'可行探索';
                const pretitle = poster.querySelector('.pretitle');
                if (pretitle) pretitle.hidden = true;
                poster.querySelector('p:not(.pretitle)').textContent = plan
                    ? `可停留 ${minutes(plan.visitSeconds)} 分鐘，抵達 ${time(plan.arrival)}`
                    : '交通證據不足，尚無可確認的探索';
                const cta = poster.querySelector('button');
                cta.removeAttribute('data-action');
                cta.textContent = '設定行程 →';
                cta.addEventListener('click',()=>go('plan'));
            }
        }
        if (page==='home') {
            const now=new Date();
            const greeting=host.querySelector('.greeting p');
            if (greeting) greeting.textContent=`${daily.format(now)}　${time(now.getTime())}（臺灣）`;
            const statusTime=document.querySelector('.status > span:first-child');
            if (statusTime) statusTime.textContent=time(now.getTime());
            const conditions=host.querySelector('.conditions');
            const w=navigator.onLine ? evidence?.weather : null;
            if (conditions?.children.length===2) {
                conditions.children[0].textContent = w?.status==='ok' ? `${w.temperature}°C · 雨量 ${w.precipitation} mm` : '天氣待取得';
                conditions.children[1].textContent = result?.source==='live' && result.baseline
                    ? `預計抵達 ${time(result.baseline.arrival)}` : '台鐵／公車狀態待確認';
            }
        }
        if (page==='home') {
            const next=host.querySelector('.home-cards button');
            if (next) {
                next.querySelector('strong').textContent=trip ? trip.arrive.slice(11) : '待設定';
                next.querySelector('p').textContent=trip ? label(trip.destination) : '選擇目的地';
                next.removeAttribute('data-action');
                next.addEventListener('click',()=>go('plan'));
            }
        }
        if (page==='map') {
            const board=host.querySelector('.map-board');
            if (board) {board.replaceChildren();drawRoutes(board,true);}
            const timing=host.querySelector('.mini-pills');
            if (timing) timing.textContent='交通時刻待確認';
        }
        if (page==='explore') {
            const title=host.querySelector('.section-head h2');
            if (title) title.textContent='精選探索示意';
        }
        const area=el('section',null,host);
        area.className='plan-entry';
        const note=document.querySelector('.specimen');
        if (note) note.textContent='交通班次待驗證・氣象與步行標示來源・活動與護照仍為示意';
        if (page==='map') button(area,'查看真實座標與步行路線',()=>go('plan-station'));
        else button(area,'查看規劃結果',()=>go('plan-results'));
        if (page==='home' && wAvailable()) el('small', '氣象模型：Open-Meteo', area);
        if (page==='map') {
            const link=el('a','© OpenStreetMap｜FOSSGIS',area);
            link.href='https://www.openstreetmap.org/copyright';
        }
    }
    return {render,enhance};
}
