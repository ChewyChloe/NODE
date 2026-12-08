import {nodeApi} from './api.js';
import {currentTrafficHandoff} from '../planning/handoff.js';
import {meetingMembers} from './group-plan.js';
import {loadActivities,loadPlaceData} from '../repository.js';
import {localEncounters} from './local-intelligence.js';
import {icon} from '../icons.js';
import {resolveCompanion,roleNames} from '../local/companion.js';
import {node,action} from '../local/ui.js';
import {buildCompanionContext} from './companion-context.js';
import {submitCompanionIntent} from './companion-intent.js';
import {runAgentTool} from './agent-tools.js';

const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const time=value=>Number.isFinite(value)?clock.format(value):'待確認';
const glyphs={plan:'train','core-journeys':'bus','core-lens':'map','local-journal':'passport','local-calendar':'cal'};

export function companionConversation(parent,ctx){
    const state=ctx.ui.conversation??={history:[],permissions:{calendar:false,history:false}};
    const role=ctx.data.profile.role;
    const character=roleNames[role]??'小旅伴';
    function avatar(host,mood,style){
        const art=node('img',null,host,style);
        art.alt='';
        art.src=resolveCompanion(role,mood)?.src??'assets/characters/green_explorer/idle.png';
        return art;
    }
    const hero=node('section',null,parent,'conversation-hero');
    const scene=node('div',null,hero,'conversation-scene');
    const stop=node('span',null,scene,'conversation-stop');
    stop.setAttribute('aria-hidden','true');stop.innerHTML=icon('bus');
    avatar(scene,'idle','conversation-hero-avatar');
    const intro=node('div',null,hero);
    node('h2','今天想去哪裡？',intro);
    node('p',character+'陪你一起想辦法。',intro);

    const thread=node('section',null,parent,'conversation-thread');
    thread.setAttribute('aria-label','旅伴對話');
    thread.setAttribute('aria-live','polite');
    const suggestions=node('section',null,parent,'conversation-suggestions');
    node('h3','你也可以試試',suggestions);
    const shortcuts=node('div',null,suggestions,'conversation-shortcuts');
    const form=node('form',null,parent,'conversation-composer');
    const input=node('input',null,form);
    input.type='text';input.maxLength=200;
    input.placeholder='和'+character+'說說你想做什麼…';
    input.setAttribute('aria-label','用一句話說明需求');
    const send=node('button',null,form,'conversation-send');
    send.type='submit';send.setAttribute('aria-label','送出訊息');
    send.innerHTML='➤';
    const privacy=node('div',null,parent,'conversation-privacy');
    const permissions=action(privacy,'資料權限',()=>permissionPanel(),'node-text');
    const mode=node('p','本機規則模式・未連接正式 AI 模型',parent,'conversation-mode');
    let externalAvailable=false;
    const provider={
        mode:'external',
        async interpret(text){
            const response=await nodeApi('/api/companion/intent',{
                method:'POST',headers:{'Content-Type':'application/json','X-Node-Companion':'1'},
                body:JSON.stringify({text}),signal:AbortSignal.timeout(6500),cache:'no-store'
            });
            return response.ok?(await response.json()).intent:null;
        }
    };
    if(navigator.onLine&&!ctx.ui.demoWorkspace&&document.body.hasAttribute('data-planning')){
        nodeApi('/api/companion/status',{cache:'no-store',signal:AbortSignal.timeout(3000)})
            .then(response=>response.ok?response.json():null)
            .then(status=>{
                externalAvailable=status?.available===true;
                if(externalAvailable&&mode.isConnected)mode.textContent=state.permissions.external?
                    '已允許外部模型解讀訊息':'本機規則模式・可在資料權限啟用外部模型';
            }).catch(()=>{});
    }

    function permissionPanel(){
        const dialog=node('dialog',null,parent,'corridor-sheet conversation-permissions');
        dialog.setAttribute('aria-label','旅伴資料權限');
        node('h3','資料權限',dialog);
        node('p','權限只在這次 App 工作階段生效。行事曆與探索紀錄保留在裝置。',dialog);
        if(externalAvailable){
            const row=node('label',null,dialog);
            const check=node('input',null,row);
            check.type='checkbox';check.checked=Boolean(state.permissions.external);
            row.append(document.createTextNode('允許將我送出的句子傳給外部模型解讀'));
            node('p','模型只會收到你送出的句子。請勿輸入地址或其他不想傳出的資訊。',dialog,'node-note');
            check.onchange=()=>{
                state.permissions.external=check.checked;
                mode.textContent=check.checked?'已允許外部模型解讀訊息':'本機規則模式';
            };
        }
        for(const [key,label] of [['calendar','允許讀取本機行事曆'],['history','允許使用探索紀錄與日誌']]){
            const row=node('label',null,dialog);
            const check=node('input',null,row);
            check.type='checkbox';check.checked=state.permissions[key];
            row.append(document.createTextNode(label));
            check.onchange=()=>{
                state.permissions[key]=check.checked;
                if(!check.checked){
                    state.history=state.history.filter(turn=>turn.answer?.permission!==key);
                    paint();
                }
            };
        }
        action(dialog,'完成',()=>dialog.close());
        dialog.addEventListener('close',()=>{dialog.remove();permissions.focus();},{once:true});
        dialog.showModal();
    }
    let expiryTimer;
    function paint(){
        clearTimeout(expiryTimer);
        let nextExpiry=Infinity;
        const now=Date.now();
        thread.replaceChildren();
        for(const turn of state.history){
            const user=node('div',null,thread,'conversation-user');
            node('p',turn.text,user);
            node('span','你',user);
            const reply=node('div',null,thread,'conversation-reply');
            let answer=turn.answer;
            if(answer?.result){
                const expires=answer.result.validUntil;
                if(!navigator.onLine||!Number.isFinite(expires)||expires<=now){
                    answer={message:'交通資料已失效，請重新核對班次。',route:'plan'};
                }else nextExpiry=Math.min(nextExpiry,expires);
            }
            avatar(reply,answer?.route==='core-journeys'?'thinking':'idle','conversation-avatar');
            node('p',answer?.message??'正在核對…',reply);
            if(!answer||turn.dismissed)continue;
            if(answer.route||answer.permission||answer.calendar){
                const tile=node('article',null,thread,'conversation-result');
                tile.dataset.kind=answer.calendar?'calendar':answer.route==='local-journal'?'journal':answer.result?.recommendations.length?'places':'transport';
                const heading=node('div',null,tile,'conversation-result-head');
                const badge=node('span',null,heading,'conversation-result-icon');
                badge.innerHTML=icon(glyphs[answer.route]??'cal');
                const summary=node('div',null,heading);
                node('h3',answer.title??(answer.route==='core-journeys'?'先確認目前站點':answer.route==='local-journal'?'旅程日誌預覽':
                    answer.result?.recommendations.length?'探索建議':answer.result?.baseline?'行程比較':'先核對行程'),summary);
                if(answer.route==='core-journeys')node('p','核對班次後才能判斷是否來得及。',summary);
                if(answer.calendar)node('p',answer.calendar.title+'・'+time(answer.calendar.at),summary);
                if(answer.journal)node('p',answer.journal,summary);
                for(const item of answer.localItems??[])node('p',item,tile);
                if(answer.source?.startsWith('https://')){
                    const link=node('a','核對資料來源',tile,'node-text');
                    link.href=answer.source;link.target='_blank';link.rel='noopener noreferrer';
                }
                for(const plan of answer.result?.recommendations??[]){
                    node('p',plan.title+'・可停 '+Math.floor(plan.visitSeconds/60)+' 分・最晚 '+time(plan.leaveBy)+' 離開',tile);
                }
                if(answer.result?.baseline){
                    const comparison=node('details',null,tile);
                    node('summary','比較抵達時間',comparison);
                    node('p','直接前往 '+time(answer.result.baseline.arrival),comparison);
                    for(const plan of answer.result.recommendations)node('p',plan.title+' '+time(plan.arrival),comparison);
                }
                const controls=node('div',null,tile,'conversation-result-actions');
                if(answer.permission&&!answer.route)action(controls,'資料權限',permissionPanel,'conversation-primary');
                else if(answer.route)action(controls,answer.route==='local-journal'?'開啟日誌':'前往核對',()=>{if(answer.station)ctx.ui.placeStation=answer.station;ctx.go(answer.route);},'conversation-primary');
                action(controls,'今天先略過',()=>{turn.dismissed=true;paint();},'node-text');
            }
        }
        if(Number.isFinite(nextExpiry))expiryTimer=setTimeout(()=>{
            if(thread.isConnected)paint();
        },Math.max(0,nextExpiry-Date.now()));
    }
    async function submit(text){
        text=text.trim();
        if(!text||text.length>200||state.pending)return;
        state.pending=true;send.disabled=true;input.value='';
        const turn={text};
        state.history=[...state.history.slice(-5),turn];
        paint();
        try{
            const now=Date.now();
            if(/今天.*行程|查看.*行事曆/.test(text)){
                if(!state.permissions.calendar)turn.answer={permission:'calendar',title:'先確認行事曆權限',
                    message:'你可以決定是否讓我查看這次的本機行程。'};
                else{
                    const result=runAgentTool('get_next_calendar_event',{},{
                        permissions:new Set(['calendar:read']),now,data:ctx.data
                    });
                    turn.answer={calendar:result.value,permission:'calendar',route:'local-calendar',title:'下一個行程',
                        message:result.value?'找到下一筆本機行程。':'目前沒有下一筆行程。'};
                }
            }else{
                const demo=Boolean(ctx.ui.demoWorkspace);
                const external=externalAvailable&&state.permissions.external&&navigator.onLine&&!demo;
                const data=ctx.data;
                const published=window.nodePlanningContext;
                const handoff=!demo&&currentTrafficHandoff(published,data.events,now,navigator.onLine)?published:null;
                const context=buildCompanionContext({...data,events:state.permissions.calendar?data.events:[],visits:state.permissions.history?data.visits:[]},
                    {handoff,online:navigator.onLine,demo,now});
                let catalog,activities=[];
                if(!demo&&(external||/展覽|市集|活動|書店|開嗎|公休|營業嗎|以前|歷史|時光機|今昔/.test(text))){
                    catalog=await loadPlaceData().catch(()=>null);
                    if(catalog&&navigator.onLine){
                        const feed=await loadActivities().catch(()=>null);
                        const rows=localEncounters({feed,catalog,handoff,now,interests:context.interests,notices:context.notices,
                            stationIds:[...catalog.rail,...catalog.bus].map(row=>row.id)});
                        activities=rows.map(row=>({id:row.event.id,title:row.event.title,category:row.event.category,
                            price:row.event.price,windowState:row.time.state,checkedAt:Date.parse(row.event.checkedAt),
                            validUntil:Date.parse(row.event.checkedAt)+7*86400000}));
                    }
                }
                turn.answer=await submitCompanionIntent(text,{request:handoff?.request,evidence:handoff?.evidence,
                    now,weather:context.weather,notices:context.notices,catalog,activities,
                    preferences:context.preferences,calendar:context.calendar,
                    meetingMinutes:ctx.ui.groupPlan?.stayMinutes,groupMembers:demo?[]:meetingMembers(ctx.ui.groupPlan?.participants),historyPlace:ctx.ui.historyPlace,communityOptIn:data.profile.community,stationIds:handoff?.stationIds??[],
                    visitedPlaces:state.permissions.history?new Set(context.visitedPlaces):undefined,
                    visitedStations:state.permissions.history?new Set(context.visitedStations):undefined},
                    external&&state.permissions.external?provider:undefined);
                if(external)mode.textContent=turn.answer.mode==='external'?
                    '外部模型已解讀需求・結果由 NODE 核對':'本次以本機規則處理';
                if(state.permissions.history)turn.answer.permission='history';
                if(turn.answer.route==='local-journal'){
                    const entry=state.permissions.history?data.entries.filter(row=>row.date===context.day).at(-1):null;
                    turn.answer.journal=entry?entry.text?.trim().slice(0,100)||'今天已有日誌，可在日誌頁繼續編輯。':'可開啟日誌查看或新增草稿。';
                    if(entry)turn.answer.permission='history';
                }
            }
        }catch{
            turn.answer={message:'目前無法核對，可以稍後再試。'};
        }finally{
            state.pending=false;send.disabled=false;
            if(thread.isConnected){paint();thread.lastElementChild?.scrollIntoView({block:'nearest'});}
        }
    }
    form.addEventListener('submit',event=>{
        event.preventDefault();
        if(!input.value.trim()){input.placeholder='先輸入一句話，例如：想找個地方散步';input.focus();return;}
        submit(input.value);
    });
    for(const [symbol,title,text] of [['walk','找個地方散步','想找個地方散步'],['cal','看看今天行程','看看今天行程'],
        ['pin','推薦沿線景點','推薦沿線景點']]){
        const button=action(shortcuts,title,()=>submit(text),'conversation-shortcut');
        button.insertAdjacentHTML('afterbegin',icon(symbol));
    }
    paint();
}
