import {chooseGuideLength,guideText,guideTiers} from './guide-content.js';
import {loadPlaceData} from './local-places.js';
import {attachWindowScene} from './window-scene.js';
import {appendArtwork} from './artwork.js';
import {stations,collection,newId} from '../local/domain.js';
import {node,action,card,field} from '../local/ui.js';

export const museumSource='https://www.ceramics.ntpc.gov.tw/xmdoc/cont?xsmsid=0L196418676818644838&sid=0L196422589861814951';
export const heritage={
    ceramics:{id:'ceramics',station:'yingge',place:'ceramics',building:'新北市立鶯歌陶瓷博物館',
        topic:'陶瓷工藝',story:'從鶯歌車站出發，可以到新北市立鶯歌陶瓷博物館認識地方陶瓷。館方提供展覽與參觀資訊，出發前可以先查看最新公告。',
        source:museumSource,rights:'館方公開網頁。本站僅自撰摘要與連結，插圖非史料。'}
};
const railPoints=stations.map(s=>s.id);
function sourceLink(parent,entry){
    const source=node('details',null,parent,'node-story-source');
    node('summary','資料來源',source);
    node('p',entry.building+'官方網站。'+entry.rights,source,'node-note');
    const link=node('a','開啟館方官網（新分頁）',source,'node-text');
    link.href=entry.source;link.target='_blank';link.rel='noopener noreferrer';
}
export function heritageCard(parent,entry,ctx){
    const story=card(parent,entry.building,entry.story,'pink');
    sourceLink(story,entry);
    const saved=ctx.data.favorites.some(row=>row.place===entry.place);
    action(story,saved?'已加入收藏':'收藏故事與地點',()=>{
        if(saved){ctx.go('local-favorites');return;}
        ctx.change(d=>d.favorites.push({id:newId(),place:entry.place,status:'wish'}),'已加入探索收藏');
    },'node-text');
    return story;
}
let talking=false;
function stopTalking(){
    if(talking)window.speechSynthesis?.cancel();
    talking=false;
}
globalThis.window?.addEventListener('hashchange',stopTalking);
export function windowGuide(parent,ctx){
    const state=ctx.ui.guide??={index:0,sim:false,reverse:false};
    const order=state.reverse?[...railPoints].reverse():railPoints;
    const station=state.selectedStation??stations.find(s=>s.id===order[state.index]);
    const next=stations.find(s=>s.id===order[state.index+1]);
    const story=Object.values(heritage).find(item=>item.station===station.id);
    const alert=node('p',ctx.mood.state==='traffic'?'交通提醒 · 請以官方資訊為準。':'班次和實際位置待確認。',parent,'core-warning');
    alert.setAttribute('role','alert');
    function traffic(event){if(event.detail==='traffic'){stopTalking();alert.textContent='交通提醒 · 語音已停止，請以官方資訊為準。';}}
    const listener=new AbortController();
    window.addEventListener('node:companion',traffic,{signal:listener.signal});
    const observer=new MutationObserver(()=>{if(!alert.isConnected){listener.abort();observer.disconnect();stopTalking();}});
    observer.observe(parent.parentElement,{childList:true,subtree:true});
    const scene=node('section',null,parent,'core-window');
    appendArtwork(scene,'window.station.'+station.id);
    appendArtwork(scene,'companion.window');
    node('p',state.sim?'模擬旅程・第 '+(state.index+1)+' 站':'手動瀏覽・目前查看',scene);
    node('h3',station.name,scene);
    node('p',state.selectedStation?'由地理路廊手動開啟':next?'下一站 '+next.name:'已到本次導覽末站',scene);
    attachWindowScene(parent,ctx,state,station);
    const track=node('div',null,parent,'core-track');
    function select(index){stopTalking();state.selectedStation=null;state.index=index;ctx.redraw();}
    order.forEach((id,index)=>{
        const button=action(track,stations.find(s=>s.id===id).name,()=>select(index),'core-stop');
        button.setAttribute('aria-pressed',String(index===state.index));
    });
    const row=node('div',null,parent,'core-segments');
    action(row,state.sim?'結束模擬':'開啟模擬',()=>{state.sim=!state.sim;select(0);});
    action(row,'反向瀏覽',()=>{state.reverse=!state.reverse;select(0);});
    if(next)action(row,'下一站',()=>select(state.index+1));
    const reading=node('section',null,parent);
    const loading=node('p','正在讀取地方故事…',reading,'node-note');
    loadPlaceData().then(data=>{
        if(!reading.isConnected)return;
        loading.remove();
        const places=data.places.filter(p=>p.station===station.id);
        const place=places.find(p=>p.id===story?.place)??places[0];
        if(!place){card(reading,'這站的故事尚未收錄','有可查證來源後才會加入。','cream');return;}
        const panel=story?heritageCard(reading,story,ctx):card(reading,place.name,'地方資料與文字導覽','pink');
        if(!story){
            const link=node('a','地方原始來源',panel,'node-text');link.href=place.source;
            const saved=ctx.data.placeBookmarks.includes(place.id);
            action(panel,saved?'已收藏地方':'收藏地方',()=>{if(!saved)ctx.change(d=>d.placeBookmarks.push(place.id),'地方已收藏');},'node-text');
        }
        const remembered=ctx.data.guideProgress.find(row=>row.id===place.id);
        const print=field(panel,'導覽版本','length',{options:Object.entries(guideTiers).map(([seconds,label])=>[seconds,label+'（'+(seconds==='180'?'文字深讀':seconds+' 秒級')+'）']),value:String(remembered?.length??30)});
        const available=field(panel,'手動設定尚可閱讀時間','available',{options:[['','不限制'],['15','15 秒'],['30','30 秒'],['60','60 秒'],['90','90 秒']],value:''});
        const prose=node('p',null,panel);
        const voiceStatus=node('p',null,panel,'node-note');voiceStatus.setAttribute('role','status');
        const play=action(panel,'朗讀故事',()=>{
            if(ctx.mood.state==='traffic'){voiceStatus.textContent='目前有交通提醒，請先閱讀提醒。';return;}
            if(!prose.textContent)return;
            const synth=window.speechSynthesis;
            const voice=synth?.getVoices().find(v=>/^zh[-_]TW$|^zh[-_]Hant(?:[-_]TW)?$/i.test(v.lang)&&v.localService);
            if(!voice){voiceStatus.textContent='裝置沒有可用的繁體中文離線語音，可直接閱讀上文。';return;}
            if(talking&&synth.paused){synth.resume();voiceStatus.textContent='正在朗讀';return;}
            stopTalking();
            const utterance=new SpeechSynthesisUtterance(prose.textContent);utterance.voice=voice;utterance.lang=voice.lang;
            utterance.onend=()=>{talking=false;voiceStatus.textContent='朗讀結束';};
            utterance.onerror=()=>{talking=false;voiceStatus.textContent='無法朗讀，可直接閱讀上文。';};
            talking=true;synth.speak(utterance);voiceStatus.textContent='正在朗讀';
        });
        function update(){
            stopTalking();
            const length=chooseGuideLength(available.value?Number(available.value):null,Number(print.value));
            prose.textContent=guideText(station,place,length);
            play.disabled=!length||length===180;
            voiceStatus.textContent=length?'文字已按版本選擇；實際語音時長依裝置而異。':'時間不足，請先留意行程。';
        }
        print.addEventListener('change',update);available.addEventListener('change',update);update();
        action(panel,'暫停朗讀',()=>{if(talking){window.speechSynthesis.pause();voiceStatus.textContent='已暫停';}},'node-text');
        action(panel,'中止朗讀',()=>{stopTalking();voiceStatus.textContent='已中止，可繼續閱讀文字';},'node-text');
        action(panel,'記住此導覽版本',()=>ctx.change(d=>{
            d.guideProgress=d.guideProgress.filter(row=>row.id!==place.id).concat({id:place.id,length:Number(print.value)});
        },'下次開啟時會沿用此版本'),'node-text');
        action(reading,'城市時光機',()=>ctx.go('local-time'));
    }).catch(()=>{if(loading.isConnected)loading.textContent='地方資料暫時無法讀取。';});
}

export function cityObjects(data){
    const visits=collection(data.visits.filter(row=>row.origin==='device'));
    return [{id:'ceramics',unlocked:visits.has('yingge'),title:'鶯歌陶器',station:'鶯歌車站'}];
}
export function miniCity(parent,ctx){
    const objects=cityObjects(ctx.data);
    const unlocked=objects.filter(o=>o.unlocked).length;
    node('p','實驗功能・'+unlocked+'／'+objects.length+' 件收藏',parent,'core-summary');
    const plaza=node('div',null,parent,'core-plaza');
    appendArtwork(plaza,'companion.city');
    for(const item of objects){
        const figure=node('figure',null,plaza,item.unlocked?'unlocked':'locked');
        if(item.unlocked)appendArtwork(figure,'city.object.'+item.id);
        else node('span','？',figure);
        node('figcaption',item.unlocked?item.title:'未解鎖・鶯歌',figure);
    }
    const notice=node('p','在鶯歌完成裝置定位打卡後，這裡會出現陶器。',parent,'node-note');
    action(parent,'和小旅伴打招呼',()=>{notice.textContent='小旅伴探出頭了。';},'node-text');
    action(parent,'陶器與地方故事',()=>ctx.go('local-culture'),'node-text');
    action(parent,'前往打卡',()=>ctx.go('local-checkin'));
    if(unlocked)action(parent,'分享我的小城市',()=>{ctx.ui.shareTheme='city';ctx.go('local-share');});
}
