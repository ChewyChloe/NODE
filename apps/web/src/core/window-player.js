import {pageTop,pills} from './place-ui.js';
// Window guide as a player: board, skip stations, pause, go quiet, alight.
// Stations change by tap or, with permission for this ride, by the phone's position.
// Train times are never estimated here; arrival reminders come from position or verified rides.
import {loadPlaceData} from './local-places.js';
import {guideText} from './guide-content.js';
import {rideRoute,approachingStation,rankVoices,stationStory,secondsToRead} from './ride-guide.js';
import {readDevicePosition} from './device-position.js';
import {buildCompanionContext} from './companion-context.js';
import {journeyReminders} from '../planning/guardian.js';
import {attachWindowScene} from './window-scene.js';
import {aiPanel,aiRequest,runAi} from './ai.js';
import {stations,newId} from '../local/domain.js';
import {node,action,sheetRow} from '../local/ui.js';
import {icon} from '../icons.js';

const LENGTHS=[[30,'30 秒'],[60,'60 秒'],[90,'90 秒']];
const VOICE_KEY='node.voice';

// --- Speech: one engine for the whole session, so a page redraw does not cut a story off. ---
const speech={utterance:null,text:'',started:0,progress:0,paused:false,onChange:()=>{}};
function storedVoice(){try{return localStorage.getItem(VOICE_KEY)??'';}catch{return '';}}
function storeVoice(uri){try{localStorage.setItem(VOICE_KEY,uri);}catch{}}
function voiceList(){return window.speechSynthesis?rankVoices(window.speechSynthesis.getVoices()):[];}
function chosenVoice(){
    const list=voiceList();
    return list.find(row=>row.voice.voiceURI===storedVoice())?.voice??list.find(row=>!row.online)?.voice??list[0]?.voice??null;
}
function silence(){
    if(window.speechSynthesis&&(speech.utterance||window.speechSynthesis.speaking))window.speechSynthesis.cancel();
    speech.utterance=null;speech.paused=false;speech.onChange();
}
function speak(text,{onEnd}={}){
    const synth=window.speechSynthesis,voice=chosenVoice();
    if(!synth||!voice)return false;
    silence();
    const utterance=new SpeechSynthesisUtterance(text);
    utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=1;
    utterance.onboundary=event=>{if(speech.utterance===utterance){speech.progress=event.charIndex/text.length;speech.onChange('progress');}};
    utterance.onend=()=>{if(speech.utterance!==utterance)return;speech.utterance=null;speech.progress=1;speech.onChange();onEnd?.();};
    utterance.onerror=()=>{if(speech.utterance===utterance){speech.utterance=null;speech.onChange();}};
    Object.assign(speech,{utterance,text,started:Date.now(),progress:0,paused:false});
    synth.speak(utterance);speech.onChange();
    return true;
}
globalThis.window?.addEventListener('hashchange',()=>{if(location.hash!=='#core-window')silence();});

/** Entry points (map, journeys, sources) may preselect a station or place through ctx.ui.guide. */
function initialState(ctx){
    const asked=ctx.ui.guide??{};
    ctx.ui.guide=null;
    const station=asked.selectedStation??stations[asked.index??0]?.id??'taipei';
    const state=ctx.ui.player??={status:'setup',from:station,to:station==='zhongli'?'taoyuan':'zhongli',index:0,
        length:60,quiet:false,gps:false,auto:true,place:null,passed:0,sceneChoice:''};
    if(asked.selectedStation||asked.index!==undefined){
        silence();Object.assign(state,{status:'setup',from:station,place:asked.selectedPlace??null});
        if(state.to===station)state.to=station==='zhongli'?'taoyuan':'zhongli';
    }
    return state;
}

export function windowPlayer(parent,ctx){
    pageTop(parent,ctx,'車窗導覽');
    node('p','一站一站聽地方故事～',parent,'page-lead');
    const state=initialState(ctx);
    const root=node('section',null,parent,'ride-player');
    const loading=node('p','正在讀取沿線站點…',root,'node-note');
    loadPlaceData().then(data=>{
        if(!root.isConnected)return;
        loading.remove();
        mount(root,ctx,state,data);
    }).catch(()=>{if(loading.isConnected)loading.textContent='沿線資料暫時無法讀取。';});
}

function mount(root,ctx,state,data){
    const rail=[...data.rail].sort((a,b)=>a.order-b.order);
    const nameOf=id=>rail.find(s=>s.id===id)?.name??'';
    let route=rideRoute(rail,state.from,state.to);
    let clock=null,tick=0;

    // Alerts outrank stories: a verified journey reminder or the alighting station stops speech.
    function warn(text){
        silence();
        state.alert=text;
        if(!state.quiet)speak(text);
        navigator.vibrate?.([200,100,200]);
        draw();
    }
    function guard(){
        if(document.hidden||state.status!=='riding')return;
        const now=Date.now();
        const reminder=ctx.data.journeys.flatMap(journey=>journeyReminders(journey,{status:'ready',validUntil:journey.validUntil,
            source:journey.source},{now,online:navigator.onLine})).find(item=>item.priority>=3);
        if(reminder&&state.alert!==reminder.title)warn(reminder.title+'・請返回行程守護。');
        const ride=buildCompanionContext(ctx.data,{online:navigator.onLine}).ride;
        if(ride?.nextStation===state.to&&ride.seconds<=0&&!state.alighting){state.alighting=true;warn('依已驗證班次，即將抵達下車站 '+nameOf(state.to)+'，請準備下車。');}
    }
    // Each redraw of the app mounts a new player; the old one's timers and listeners end with it.
    const listeners=new AbortController();
    function stopTimers(){clearInterval(clock);clock=null;wake?.release().catch(()=>{});wake=null;}
    // A web page gets no position once the phone locks, so keep the screen on while it is following one.
    let wake=null;
    async function keepAwake(){
        if(!state.gps||state.status!=='riding'||document.hidden||wake&&!wake.released||!navigator.wakeLock)return;
        try{wake=await navigator.wakeLock.request('screen');if(!clock)stopTimers();}catch{wake=null;}
    }
    const alive=()=>{if(root.isConnected)return true;stopTimers();listeners.abort();return false;};
    window.addEventListener('hashchange',()=>{stopTimers();listeners.abort();},{signal:listeners.signal});
    window.addEventListener('node:guardian-alert',event=>{if(alive()&&event.detail?.priority>=3)warn('交通提醒・請以官方資訊為準。');},{signal:listeners.signal});

    function story(stationId=route[state.index]?.id){
        const found=stationStory(data,stationId,stationId===route[state.index]?.id?state.place:null);
        if(!found)return null;
        const station=rail.find(s=>s.id===stationId);
        return {...found,text:state.rewrite?.station===stationId&&state.rewrite.length===state.length?state.rewrite.text:
            guideText(station,found.place,state.length)};
    }
    function play(){
        if(state.quiet){state.note='安靜模式中，只顯示文字。';draw();return;}
        const current=story();
        if(!current){state.note='這站的故事尚未收錄。';draw();return;}
        const ok=speak(current.text,{onEnd:()=>{
            const last=state.index>=route.length-1;
            state.note=last?'本站導覽結束。':state.gps?'導覽結束，接近下一站時會自動播放。':'導覽結束，按「下一站」繼續。';
            draw();
        }});
        if(!ok)state.note='這台裝置沒有繁體中文語音，請直接閱讀文字，或到「語音」挑選其他聲音。';
        draw();
    }
    function moveTo(index,{auto=false}={}){
        if(index<0||index>=route.length)return;
        silence();
        state.passed=Math.max(state.passed,index);
        state.index=index;state.place=null;state.rewrite=null;state.note='';
        const arriving=index===route.length-1;
        if(arriving)warn((auto?'即將抵達':'下一站是')+'你的下車站 '+route[index].name+'，請準備下車。');
        else{state.alert=null;if(state.auto&&!state.quiet)play();else draw();}
    }
    function checkPosition(){
        if(document.hidden||!state.gps||state.status!=='riding')return;
        readDevicePosition(position=>{
            if(!root.isConnected||!state.gps)return;
            const fix={lat:position.coords.latitude,lon:position.coords.longitude,accuracy:position.coords.accuracy};
            const ahead=approachingStation(route,state.index,fix);
            state.fix='定位誤差約 '+Math.round(fix.accuracy)+' 公尺';
            if(ahead)moveTo(ahead.index,{auto:true});else draw();
        },()=>{if(root.isConnected){state.gps=false;state.note='無法取得定位，已改回手動切換。';draw();}},
        {enableHighAccuracy:true,maximumAge:10000,timeout:12000});
    }
    function board(){
        route=rideRoute(rail,state.from,state.to);
        if(!route.length){state.note='上車站和下車站不能相同。';draw();return;}
        Object.assign(state,{status:'riding',index:0,passed:0,alert:null,alighting:false,note:'',rewrite:null});
        startTimers();
        if(state.auto&&!state.quiet)play();else draw();
    }
    function startTimers(){
        stopTimers();
        tick=0;
        clock=setInterval(()=>{
            if(!alive())return;
            guard();
            if(speech.utterance)drawProgress();
            if(state.gps&&++tick%15===0)checkPosition();
        },1000);
        if(state.gps){checkPosition();keepAwake();}
    }
    document.addEventListener('visibilitychange',()=>{if(alive()&&!document.hidden){keepAwake();checkPosition();}},{signal:listeners.signal});
    function alight(){silence();stopTimers();Object.assign(state,{status:'done',alert:null});draw();}

    // Lock-screen and headphone controls, where the browser supports them.
    function mediaSession(){
        if(!('mediaSession' in navigator)||state.status!=='riding')return;
        const current=route[state.index];
        navigator.mediaSession.metadata=new MediaMetadata({title:current.name,artist:'節點・車窗導覽',album:nameOf(state.from)+' → '+nameOf(state.to)});
        const handlers={play:()=>resume(),pause:()=>pause(),nexttrack:()=>moveTo(state.index+1),previoustrack:()=>moveTo(state.index-1)};
        for(const [name,handler] of Object.entries(handlers)){try{navigator.mediaSession.setActionHandler(name,handler);}catch{}}
    }
    function pause(){if(speech.utterance&&!speech.paused){window.speechSynthesis.pause();speech.paused=true;draw();}}
    function resume(){
        if(speech.utterance&&speech.paused){window.speechSynthesis.resume();speech.paused=false;draw();}
        else play();
    }

    let progressBar=null,progressTime=null;
    function drawProgress(){
        if(!progressBar?.isConnected)return;
        const total=secondsToRead(speech.text||story()?.text||'');
        const elapsed=speech.utterance?Math.min(total,Math.round(Math.max(speech.progress*total,(Date.now()-speech.started)/1000))):0;
        progressBar.value=speech.utterance?Math.max(speech.progress,elapsed/total):0;
        progressTime.textContent=clockText(elapsed)+' / 約 '+clockText(total);
    }
    const clockText=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
    speech.onChange=kind=>{if(!alive())return;if(kind==='progress')drawProgress();else draw();};

    function draw(){
        root.replaceChildren();
        if(state.status==='setup')setup();
        else if(state.status==='done')done();
        else riding();
    }

    function section(parent,title,className){
        const box=node('section',null,parent,className);
        node('h3',title,box,'node-section-title');
        return box;
    }
    /** A button drawn with an icon; the visible label (if any) sits beside it. */
    function iconButton(parent,name,label,run,className,{hidden=false}={}){
        const button=action(parent,'',run,className);
        button.innerHTML=icon(name)+(hidden?'':'<span>'+label+'</span>');
        if(hidden)button.setAttribute('aria-label',label);
        return button;
    }
    // A plain dropdown: eleven stations do not fit as pills beside the swap button.
    function chooser(parent,label,name,value,onChange){
        const wrap=node('label',null,parent,'ride-station-field');
        node('span',label,wrap,'ride-label');
        const select=node('select',null,wrap);select.name=name;
        for(const station of rail){const option=node('option',station.name,select);option.value=station.id;}
        select.value=value;
        select.addEventListener('change',()=>onChange(select.value));
        return select;
    }
    function lengthPicker(parent){
        const group=node('div',null,parent,'ride-lengths');group.setAttribute('role','group');group.setAttribute('aria-label','每站導覽長度');
        node('span','每站導覽長度',group,'ride-label');
        for(const [seconds,label] of LENGTHS){
            const button=action(group,label,()=>{state.length=seconds;state.rewrite=null;silence();draw();},'ride-chip');
            button.setAttribute('aria-pressed',String(state.length===seconds));
        }
    }
    function voicePicker(parent){
        const box=sheetRow(parent,'語音',{className:'ride-voice',subtitle:chosenVoice()?.name??'裝置沒有繁體中文語音',key:'ride-voice'});
        const list=voiceList();
        if(!list.length){node('p','這台裝置沒有繁體中文語音',box,'node-note');return;}
        const current=chosenVoice()?.voiceURI;
        for(const {voice,online,quality} of list){
            const row=node('div',null,box,'ride-voice-row');
            const pick=action(row,voice.name+(quality?'（較自然）':'')+(online?'・線上':''),()=>{storeVoice(voice.voiceURI);draw();},'ride-voice-option');
            pick.setAttribute('aria-pressed',String(voice.voiceURI===current));
            action(row,'試聽',()=>{storeVoice(voice.voiceURI);speak('窗外的風景，正一站一站往後退。');draw();},'node-text');
        }
    }
    window.speechSynthesis?.addEventListener('voiceschanged',()=>{if(alive()&&!speech.utterance)draw();},{signal:listeners.signal});

    function setup(){
        node('h3','準備上車',root,'ride-heading');
        const trip=node('section',null,root,'ride-panel');
        const pair=node('div',null,trip,'ride-pair');
        chooser(pair,'上車站','rideFrom',state.from,value=>{state.from=value;draw();});
        iconButton(pair,'swap','起訖對調',()=>{[state.from,state.to]=[state.to,state.from];draw();},'ride-swap',{hidden:true});
        chooser(pair,'下車站','rideTo',state.to,value=>{state.to=value;draw();});
        const count=rideRoute(rail,state.from,state.to).length;
        node('p',count?'共 '+count+' 站・'+nameOf(state.from)+' → '+nameOf(state.to):'上車站和下車站不能相同。',trip,count?'node-note':'node-error');
        lengthPicker(node('section',null,root,'ride-panel'));
        const how=node('section',null,root,'ride-panel');
        node('span','怎麼切換到下一站',how,'ride-label');
        pills(how,'怎麼切換到下一站',[['manual','我自己按下一站'],['gps','依手機定位自動切換']],state.gps?'gps':'manual',id=>{state.gps=id==='gps';draw();});
        if(state.gps)node('p','只在這次乘車期間讀取定位，下車後停止；不會存下位置。請讓螢幕保持開啟：手機鎖住或切到別的 App 時，網頁收不到定位，也無法提醒下車。',how,'node-note');
        voicePicker(root);
        if(state.note)node('p',state.note,root,'node-error');
        const start=action(root,'上車',board,'ride-board');start.disabled=!count;
    }

    function riding(){
        const station=route[state.index],next=route[state.index+1],current=story();
        const header=node('div',null,root,'ride-now');
        node('p',nameOf(state.from)+' → '+nameOf(state.to)+'・第 '+(state.index+1)+' / '+route.length+' 站',header,'ride-label');
        if(state.alert){const banner=node('p',state.alert,root,'ride-alert');banner.setAttribute('role','alert');}
        const art=node('div',null,root,'ride-art');
        attachWindowScene(art,ctx,state,{id:station.id});
        node('h3',station.name,root,'ride-station');
        node('p',current?current.place.name:'這站的故事尚未收錄',root,'ride-place');
        node('p',next?'下一站 '+next.name+(route.length-1-state.index>1?'・還有 '+(route.length-1-state.index)+' 站到 '+nameOf(state.to):''):'這裡是你的下車站',root,'ride-next');

        const bar=node('div',null,root,'ride-progress');
        progressBar=node('progress',null,bar);progressBar.max=1;progressBar.value=0;progressBar.setAttribute('aria-label','本站導覽進度');
        progressTime=node('span','',bar,'ride-time');
        drawProgress();

        const controls=node('div',null,root,'ride-controls');
        const previous=iconButton(controls,'previous','上一站',()=>moveTo(state.index-1),'ride-button',{hidden:true});
        previous.disabled=state.index===0;
        const speaking=speech.utterance&&!speech.paused;
        const toggle=iconButton(controls,speaking?'pause':'play',speaking?'暫停':'播放本站故事',()=>speaking?pause():resume(),'ride-button ride-play',{hidden:true});
        toggle.disabled=state.quiet||!current;
        const skip=iconButton(controls,'next','下一站',()=>moveTo(state.index+1),'ride-button',{hidden:true});
        skip.disabled=!next;

        const tools=node('div',null,root,'ride-tools');
        const quiet=iconButton(tools,state.quiet?'mute':'volume','安靜',()=>{state.quiet=!state.quiet;if(state.quiet)silence();state.note=state.quiet?'已切換安靜模式：不出聲，只顯示文字與下車提醒。':'';draw();},'ride-tool');
        quiet.setAttribute('aria-pressed',String(state.quiet));
        const auto=iconButton(tools,'autoplay','自動播放',()=>{state.auto=!state.auto;draw();},'ride-tool');
        auto.setAttribute('aria-pressed',String(state.auto));
        iconButton(tools,'alight','下車',alight,'ride-tool ride-alight');

        const status=node('p',state.note||(state.gps?'依手機定位切換站點'+(state.fix?'・'+state.fix:'')+'。實際到站以車廂廣播為準。':'手動切換站點。實際到站以車廂廣播為準。'),root,'node-note');
        status.setAttribute('role','status');

        if(current){
            const text=section(root,'導覽文字','ride-text');
            for(const paragraph of current.text.split('\n\n'))node('p',paragraph,text);
            const source=node('a','地方原始來源',text,'node-text');source.href=current.source;source.target='_blank';source.rel='noopener noreferrer';
            if(state.rewrite?.station===station.id)node('p','AI 改寫，以原始來源為準',text,'node-note');
            const saved=ctx.data.favorites.some(item=>item.place===current.place.id);
            action(text,saved?'已收藏地方':'收藏地方',()=>{if(!saved)ctx.change(d=>d.favorites.push({id:newId(),place:current.place.id,status:'wish'}),'地方已收藏');},'node-text');
            action(text,'城市時光機',()=>{silence();ctx.ui.historyPlace=current.place.id;ctx.ui.knowledgeId=null;ctx.go('local-time');},'node-text');
            aiPanel(text,'AI 口語導覽',aiTools=>{
                const write=action(aiTools,'AI 改寫成口語',()=>runAi(write,status,async()=>{
                    const {text:spoken}=await aiRequest('/api/ai/window-story',{seconds:state.length,station:station.name,
                        place:current.place.name,source:guideText(station,current.place,180)});
                    state.rewrite={station:station.id,length:state.length,text:spoken};
                    state.note='已換成 AI 口語版本。';
                    if(!state.quiet)play();else draw();
                }),'node-text');
            });
        }

        const queue=section(root,'沿途站點','ride-queue');
        const list=node('ol',null,queue);
        route.forEach((stop,index)=>{
            const item=node('li',null,list);
            const go=action(item,'',()=>moveTo(index),'ride-stop');
            go.innerHTML=(index<state.index?icon('check'):'<span class="ride-dot" aria-hidden="true"></span>')+'<span></span>';
            go.lastChild.textContent=stop.name+(index===route.length-1?'（下車）':'');
            go.setAttribute('aria-current',index===state.index?'true':'false');
            if(index<state.index)go.classList.add('passed');
        });
        lengthPicker(root);
        voicePicker(root);
        mediaSession();
    }

    function done(){
        node('h3','已下車',root,'ride-heading');
        node('p','從 '+nameOf(state.from)+' 到 '+nameOf(state.to)+'，這趟一共聽過 '+(state.passed+1)+' 站的故事。',root);
        if(stations.some(s=>s.id===state.to))action(root,'在 '+nameOf(state.to)+' 打卡',()=>{ctx.ui.checkStation=state.to;ctx.go('local-checkin');});
        action(root,'回程再聽一次',()=>{[state.from,state.to]=[state.to,state.from];state.status='setup';draw();},'node-text');
        action(root,'重新選站',()=>{state.status='setup';draw();},'node-text');
    }

    if(state.status==='riding')startTimers();
    draw();
}
