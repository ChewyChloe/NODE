import {statsPage} from '../core/exploration-stats.js';
import {localPlaces} from '../core/local-places.js';
import {appInstall} from '../core/pwa.js';
import {groupPlan} from '../core/group-plan.js';
import {explorationAtlas} from '../core/exploration-profile.js';
import {announcementDrafts} from '../core/activity-radar.js';
import {reminderCenter} from '../core/reminders.js';
import {recommendationPage} from '../core/recommendation-view.js';
import {calendarImport} from '../core/calendar-view.js';
import {avatarSettings} from './avatar.js';
import {lens,lensRoute,lensActive} from '../core/lens.js';
import {windowGuide,miniCity} from '../core/heritage.js';
import {camera} from '../core/camera.js';
import {companionTools} from '../core/tools.js';
import {createRepository} from './store.js';
import {collection,localDay,taskProgress,earnedBadges,stations,roleNames,eventsInMonth,dayAt,moveMonth} from './domain.js';
import {moods,transition} from './companion.js';
import {personalSettings,commute,calendar,backups,drawCompanion} from './personal.js';
import {passportPanel,checkin,history,tasks,favorites,journal} from './discover.js';
import {share} from './share.js';
import {culture,timeMachine,community,communityDetail,activities} from './sources.js';
import {node,action,card} from './ui.js';

const sections = {
    'core-stats':['探索回顧','每月與年度的本機探索紀錄',statsPage],
    'core-local-places':['地方路廊與地方探索','依實際地圖與核對資料瀏覽',localPlaces],
    'core-install':['安裝與離線','主畫面啟動與版本更新',appInstall],
    'core-group':['本機共遊規劃','手動比較集合點及可用時段',groupPlan],
    'core-atlas':['個人探索版圖','按探索證據分開顯示',explorationAtlas],
    'core-reminders':['行程提醒中心','本機倒數與前景提醒',reminderCenter],
    'core-recommend':['個人化探索','依可行方案與探索偏好排序',recommendationPage],
    'core-lens':['時間透鏡','調整出發、抵達與安全緩衝',lens],
    'core-lens-route':['探索路線','搭車、步行與停留順序',lensRoute],
    'core-lens-active':['行程守護','示意旅程',lensActive],
    'core-window':['車窗探索','沿著站序閱讀地方故事',windowGuide],
    'core-camera':['探索相機','把照片存進本機日誌',camera],
    'core-city':['我的小城市','用探索紀錄收集地方物件',miniCity],
    'core-companion':['旅行小旅伴','查看行程、收藏與探索偏好',companionTools],
    'local-avatar':['更換大頭貼','選擇系統角色或上傳照片',avatarSettings],
    'local-settings':['個人設定','角色、興趣與隱私',personalSettings],
    'local-commute':['常用通勤','安排每週通勤路線',commute],
    'local-calendar-import':['匯入行事曆','核對後才會儲存至本機',calendarImport],
    'local-calendar':['我的行事曆','這個月想怎麼安排？',calendar],
    'local-passport':['我的城市護照','把每一站收成一枚印章',passportPanel],
    'local-checkin':['站點打卡','把此刻留在護照裡',checkin],
    'local-history':['探索地圖與紀錄','回頭看看走過哪些站',history],
    'local-tasks':['探索任務','順路就做，有空再走',tasks],
    'local-companion':['我的陪伴角色','一個小旅伴，一段自己的路',companionPage],
    'local-favorites':['探索收藏','想去和去過，分開收藏',favorites],
    'local-journal':['城市日誌','留下一段日常的小發現',journal],
    'local-share':['分享紀念卡','做一張屬於自己的探索卡',share],
    'local-announcement':['地方公告草稿','自行核對原文與來源',announcementDrafts],
    'local-activities':['公開文化活動','沿線的展覽、表演與小事',activities],
    'local-culture':['地方故事','讀一點街區的文化',culture],
    'local-time':['城市時光機','循著來源尋找城市的不同時刻',timeMachine],
    'local-community':['順路公益','有空、順路、也有意願再參與',community],
    'local-community-detail':['公益活動詳情','活動資訊與官方來源',communityDetail],
    'local-backup':['本機資料管理','備份、匯入及清除',backups]
};
export const localRoutes = Object.keys(sections);

function companionPage(parent,ctx) {
    drawCompanion(parent,ctx.data,ctx.mood,()=>ctx.react('tap'));
    action(parent,'換一位陪伴角色',()=>ctx.go('local-settings'));
}
function navigationCards(parent,routeList,go) {
    const menu=node('div',null,parent,'node-menu');
    for(const [index,key] of routeList.entries()){
        const button=action(menu,sections[key][0],()=>go(key),'node-menu-card '+['purple','pink','lime','cream'][index%4]);
        node('small',sections[key][1],button);
        expectArrow(button);
    }
}
function expectArrow(button) {
    const lead=node('span','›',button,'node-menu-arrow');lead.setAttribute('aria-hidden','true');
}

export function mountLocal(storage,go,redraw,refreshCompanion=()=>{}) {
    const repo=createRepository(storage);
    const ui={};
    let {data,error}=repo.load();
    let needsRecovery=Boolean(error?.includes('無法讀取'));
    let notice=null,noticeRoute='',mood='idle',timer;
    const ctx={
        ui,repo,go,redraw,current:()=>data,
        get data(){return data;},
        get mood(){return {state:mood,copy:moods[mood]};},
        showError(message){error=message;redraw();},
        set(next,message){
            clearTimeout(timer);data=next;needsRecovery=false;error=null;notice=message;noticeRoute=location.hash;mood='idle';redraw();
        },
        change(change,message,event){
            if(needsRecovery){redraw();return false;}
            const draft=structuredClone(data);
            try {change(draft);repo.save(draft);}
            catch(e){notice=null;error=e.message;redraw();return false;}
            data=draft;
            error=null;notice=message;noticeRoute=location.hash;
            if(event)ctx.react(event,false);
            redraw();
            if(event&&mood===event)refreshCompanion(true);
            return true;
        },
        react(event,paint=true){
            const next=transition(mood,event);
            if(next===mood && event!==mood)return;
            mood=next;
            clearTimeout(timer);
            if(mood!=='idle'&&mood!=='traffic')timer=setTimeout(()=>{
                mood='idle';
                refreshCompanion(false);
            },mood==='blink'?210:1900);
            if(paint)refreshCompanion(true);
        }
    };
    window.addEventListener('node:companion',event=>ctx.react(event.detail));
    function alert(parent) {
        if(!error&&(!notice||noticeRoute!==location.hash))return;
        const text=node('p',error??notice,parent,error?'node-error':'node-notice');
        text.setAttribute('role',error?'alert':'status');
    }
    function render(parent,page) {
        const [title,subtitle,build]=sections[page];
        parent.classList.add('node-local');
        if(page==='core-local-places')parent.classList.add('corridor-page');
        action(parent,'‹ 我的節點',()=>go('user'),'node-action node-back');
        const heading=node('div',null,parent,'node-section-head');
        node('h2',title,heading);
        node('p',subtitle,heading);
        const marks={'local-settings':'plan-settings-art','local-calendar':'plan-settings-art',
            'local-passport':'passport-book','local-checkin':'buddy','local-culture':'station-pottery',
            'core-local-places':'characters/green_explorer/exploring','local-share':'plan-route-art','local-journal':'plan-route-art'};
        const mark = marks[page];
        if(mark){
            heading.classList.add('has-art');
            const art=node('img',null,heading);
            art.src='assets/'+mark+'.png';art.alt='';
        }
        alert(parent);
        if((page.startsWith('core-')&&!['core-window','core-local-places'].includes(page))||['local-calendar-import','local-announcement'].includes(page))node('p','功能測試介面・正式設計待提供',parent,'node-note');
        build(parent,ctx);
        if(['core-companion','core-lens-active'].includes(page))drawCompanion(parent,data,ctx.mood,()=>ctx.react('tap'));
    }
    function enhance(parent,page) {
        if(page==='home'){
            const month=localDay().slice(0,7);
            const next=[...eventsInMonth(data.events,month),...eventsInMonth(data.events,moveMonth(month,1))]
                .find(e=>dayAt(e.occurrence,e.time)>=Date.now());
            const row=parent.querySelector('.home-cards button');
            if(next&&row){
                row.querySelector('strong').textContent=next.time;
                row.querySelector('p').textContent=next.title;
                row.addEventListener('click',event=>{event.stopImmediatePropagation();go('local-calendar');},true);
            }
            return;
        }
        if(page==='map'){
            const geo=node('div',null,parent,'node-local node-map-layer');
            action(geo,'開啟實際地理地圖',()=>go('core-local-places'),'node-action');
            if(!data.profile.community)return;
            const layer=node('section',null,parent,'node-local node-map-layer');
            card(layer,'順路公益圖層','目前沒有已核實的場次。','lime');
            action(layer,'查看公益圖層',()=>go('local-community'),'node-text');
            return;
        }
        if(!['user','passport','explore'].includes(page))return;
        const section=node('section',null,parent,'node-local node-entrance');
        if(page==='user'){
            const personal=parent.querySelector('.profile-page');
            const heading=personal?.querySelector('h2');
            if(heading&&data.profile.name)heading.textContent=data.profile.name+'的節點';
            node('h2','把日常安排好',section);
            node('p','本機工作區 · 狀態與紀錄保存在這台裝置。',section,'node-note');
            alert(section);
            navigationCards(section,['local-settings','local-commute','local-calendar','core-reminders','core-recommend','core-group','core-install','local-companion','local-favorites','local-journal','core-companion','local-backup'],go);
        } else if(page==='passport'){
            node('h2','探索留下了什麼？',section);
            navigationCards(section,['local-history','local-checkin','local-share','local-passport','local-journal','core-atlas','core-stats'],go);
        } else {
            const todayTasks=taskProgress(data.visits,localDay().slice(0,7));
            const ribbon=parent.querySelector('.task-band');
            if(ribbon){
                const done=todayTasks.filter(t=>t.complete).length;
                ribbon.querySelector('p').textContent='本機任務・有空再完成';
                const progress=ribbon.querySelector('progress');
                progress.max=todayTasks.length;progress.value=done;
                ribbon.querySelector('strong').textContent=done+'/'+todayTasks.length;
            }
            node('h2','沿途還有這些',section);
            const routes=['local-tasks','local-activities','local-culture','local-time','core-window','core-local-places'];
            if(data.profile.community)routes.push('local-community');
            navigationCards(section,routes,go);
            if(!data.profile.community) action(section,'順路公益設定',()=>go('local-community'),'node-text');
        }
    }
    return {
        render,enhance,
        get mood(){return ctx.mood;},
        get calendarPlan(){return ui.calendarPlan;},
        greet:()=>ctx.react('tap'),
        get data(){return data;},
        passportState:()=>{
            const complete=earnedBadges(data.visits);
            return {collected:collection(data.visits),total:stations.length,complete,enabled:true};
        },
        openStamp(index) {
            const ids=['taipei','yingge',null,null,'zhongli'];
            ui.stamp=ids[index];
            go('local-passport');
        },
        notifications(){
            return !data.profile.notices ? '應用程式內通知已關閉。' : notice || '目前沒有新的本機通知。';
        },
        updateStations(ids) {
            ctx.change(d=>{d.stationBookmarks=[...ids];},'車站收藏已更新');
        },
        openBadge(index) {
            const badge=earnedBadges(data.visits)[index];
            return badge ? {title:badge.reward,message:badge.label+' · '+(badge.period==='monthly'?badge.earnedMonth+' 月度任務':'一次限定任務')} :
                {title:'待解鎖徽章',message:'完成探索任務後會在護照出現。'};
        },
        roleLabel:()=>roleNames[data.profile.role]
    };
}
