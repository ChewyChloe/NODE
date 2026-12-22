import {dataGaps} from '../core/data-gaps.js';
import {privacyView} from './privacy-view.js';
import {accountView} from './account-view.js';
import {createSync} from './sync.js';
import {createGoogleCalendar} from '../core/google-calendar.js';
import {demoWorkspace,persistDemo} from '../core/demo-workspace.js';
import {journeys,refreshJourneys} from '../core/journey-view.js';
import {welcome} from '../core/welcome.js';
import {eligibleActivities,loadActivities,loadPlaceData} from '../repository.js';
import {statsPage} from '../core/exploration-stats.js';
import {localPlaces} from '../core/local-places.js';
import {appInstall} from '../core/pwa.js';
import {groupPlan} from '../core/group-plan.js';
import {groupOnline} from '../core/group-online-view.js';
import {explorationAtlas,routeRecords} from '../core/exploration-profile.js';
import {announcementDrafts} from '../core/activity-radar.js';
import {reminderCenter} from '../core/reminders.js';
import {recommendationPage} from '../core/recommendation-view.js';
import {calendarImport} from '../core/calendar-view.js';
import {avatarSettings} from './avatar.js';
import {lens,lensRoute,lensActive} from '../core/lens.js';
import {miniCity} from '../core/heritage.js';
import {windowPlayer} from '../core/window-player.js';
import {storyEditor} from '../share/story-editor.js';
import {camera} from '../core/camera.js';
import {companionConversation} from '../core/companion-conversation.js';
import {empty} from './store.js';
import {createWorkspaceRepository} from './database.js';
import {collection,localDay,earnedBadges,stations,roleNames,taskProgress} from './domain.js';
import {moods,transition} from './companion.js';
import {personalSettings,commute,calendar,backups,drawCompanion} from './personal.js';
import {passportPanel,checkin,history,tasks,journal,memoryWall} from './discover.js';
import {favorites} from './favorites-view.js';
import {share} from './share.js';
import {culture,timeMachine,community,communityDetail,activities} from './sources.js';
import {node,action,card} from './ui.js';
import {today} from './today.js';
import {freshOf,playStamp} from '../core/badge-seen.js';
import {pageTop,glyph,linkRow,PlaceThumbnail,BookmarkButton} from '../core/place-ui.js';
import {loadTaoyuanStories,featuredStories,storyArt} from '../core/taoyuan.js';

const sections = {
    'core-demo':['示意工作區','競賽展示・與正式紀錄隔離',demoWorkspace],
    'core-journeys':['我的行程','',journeys],
    'core-welcome':['開始使用節點','',welcome],
    'core-stats':['探索回顧','',statsPage],
    'core-local-places':['附近探索','',localPlaces],
    'core-install':['安裝與離線','',appInstall],
    'core-group':['和朋友一起探索','',groupOnline],
    'core-group-local':['在這支手機試排','',groupPlan],
    'core-atlas':['個人探索版圖','',explorationAtlas],
    'core-reminders':['行程提醒中心','',reminderCenter],
    'core-recommend':['個人化探索','',recommendationPage],
    'core-lens':['時間透鏡','',lens],
    'core-lens-route':['探索路線','',lensRoute],
    'core-lens-active':['行程守護','',lensActive],
    'core-window':['車窗導覽','一站一站聽地方故事',windowPlayer],
    'core-camera':['探索相機','',camera],
    'core-city':['我的小城市','',miniCity],
    'core-companion':['和旅伴聊聊','',companionConversation],
    'local-avatar':['更換大頭貼','',avatarSettings],
    'local-privacy':['隱私與使用條款','',privacyView],
    'local-account':['帳號與同步','',accountView],
    'local-settings':['個人設定','',personalSettings],
    'local-commute':['常用通勤','',commute],
    'local-calendar-import':['匯入行事曆','',calendarImport],
    'local-calendar':['我的行事曆','',calendar],
    'local-passport':['印章與紀念章','',passportPanel],
    'local-checkin':['站點打卡','',checkin],
    'local-history':['探索紀錄','',history],
    'local-tasks':['探索任務','',tasks],
    'local-companion':['我的旅伴','',companionPage],
    'local-favorites':['我的收藏','',favorites],
    'local-memory':['地方留言牆','地方心得與投稿草稿',memoryWall],
    'local-journal':['日誌與繪本','寫下日誌，選幾頁收進你的私人繪本',journal],
    'local-share':['分享紀念卡','',share],
    'local-story':['分享探索卡','',storyEditor],
    'local-announcement':['地方公告草稿','自行核對原文與來源',announcementDrafts],
    'local-activities':['沿線活動','今天的路上，有什麼新鮮事？',activities],
    'local-culture':['地方故事','',culture],
    'local-time':['城市時光機','',timeMachine],
    'local-community':['順路公益','捐血與志工活動的官方資訊',community],
    'local-community-detail':['公益活動詳情','',communityDetail],
    'core-gaps':['補資料清單','',dataGaps],
    'local-backup':['本機資料管理','',backups]
};
export const localRoutes = Object.keys(sections);

function companionPage(parent,ctx) {
    const role=ctx.data.profile.role;
    const hero=card(parent,roleNames[role],null,'cream');
    hero.classList.add('design-companion-hero');
    drawCompanion(hero,ctx.data,ctx.mood,()=>ctx.react('tap'));
    const met=ctx.data.profile.companionMet?.[role];
    if(met)node('p','相遇日 '+met,hero);
    const visits=ctx.data.visits.filter(row=>row.role===role&&row.origin==='device'&&row.kind==='visit');
    const memories=card(parent,'旅程回憶',visits.length?'一起打卡 '+visits.length+' 次':'打卡後會留下紀錄','cream');
    action(memories,'查看小城市與配件',()=>ctx.go('core-city'),'node-text');
    action(parent,'換一位旅伴',()=>ctx.go('local-settings'));
}
/** 探索: category chips, the featured pick, 精選探索, today's task, nearby activities, then every tool. */
function exploreMagazine(section,ctx){
    section.classList.add('explore-mag');
    const poster=section.parentElement.querySelector('.poster');
    const interests=node('div',null,null,'explore-chips');
    (poster??section).before(interests);
    interests.setAttribute('aria-label','依興趣探索');
    const byType=(type,data)=>data.places.find(row=>row.type===type);
    const openType=type=>loadPlaceData().then(data=>{
        const match=byType(type,data);
        ctx.ui.placeFilters={...(ctx.ui.placeFilters??{}),kind:match?type:''};
        if(match)ctx.ui.placeStation=match.station;
        ctx.go('core-local-places');
    }).catch(()=>ctx.go('core-local-places'));
    for(const [icon,label,run] of [['train','老建築',()=>{ctx.ui.placeFilters={...(ctx.ui.placeFilters??{}),kind:''};ctx.ui.placeStation='taoyuan';ctx.go('core-local-places');}],
        ['event','活動',()=>ctx.go('local-activities')],['book','故事',()=>ctx.go('local-culture')],['food','美食',()=>openType('特色餐飲')],
        ['walk','散步',()=>ctx.go('core-recommend')],['camera','拍照',()=>ctx.go('core-camera')],['flag','任務',()=>ctx.go('local-tasks')]]){
        const chip=action(interests,'',run,'explore-chip');chip.innerHTML=glyph(icon)+'<span>'+label+'</span>';
    }
    const head=(title,more,run)=>{
        const row=node('div',null,section,'explore-head');
        node('h2',title,row);
        if(more){const link=action(row,'',run,'explore-more');link.innerHTML='<span>'+more+'</span>'+glyph('chevron');}
        return row;
    };
    head('桃園精選探索','看更多',()=>{ctx.ui.placeStation='taoyuan';ctx.go('core-local-places');});
    const list=node('div',null,section,'explore-features');
    Promise.all([loadPlaceData(),loadTaoyuanStories()]).then(([data,stories])=>{
        if(!list.isConnected)return;
        const rows=featuredStories(stories).slice(0,4);
        if(!rows.length)node('p','沒有可顯示的地點',list,'node-note');
        for(const story of rows){
            const place=data.places.find(row=>row.id===story.placeId);
            const item=action(list,'',()=>{ctx.ui.placeStation=story.station;ctx.ui.focusPlace=story.placeId;ctx.ui.storyId=story.id;ctx.go('local-culture');},'explore-feature');
            node('strong',story.name,item);
            PlaceThumbnail(item,storyArt(story));
            node('small',story.theme,item,'explore-feature-theme');
            const tags=node('span',null,item,'explore-feature-tags');
            const walk=place&&data.walks.find(w=>w.from===story.station&&w.to===place.id);
            node('span',story.district,tags);
            node('span',walk?.meters?'步行約 '+walk.meters+' 公尺':'步行待確認',tags,walk?.meters?'is-lime':'');
        }
    }).catch(()=>node('p','地點資料暫時無法載入',list,'node-note'));

    const rules=taskProgress(ctx.data.visits,localDay().slice(0,7)).filter(rule=>rule.unlocked);
    const next=rules.find(rule=>!rule.complete)??rules[0];
    const quest=action(section,'',()=>ctx.go('local-tasks'),'explore-quest');
    const questText=node('span',null,quest,'explore-quest-text');
    node('strong','今日探索任務',questText);
    node('small',next?next.label:'完成第一次打卡就會開放任務',questText);
    const track=node('span',null,questText,'explore-quest-bar');
    const fill=node('em',null,node('i',null,track));
    fill.style.width=next?(next.progress/next.target*100)+'%':'0%';
    node('b',next?next.progress+'/'+next.target:'0/1',track);
    const flag=node('img',null,quest,'explore-quest-art');flag.src='assets/characters/mint_flag_guide/happy.png';flag.alt='';

    head('共遊・附近活動','看全部',()=>ctx.go('local-activities'));
    const events=node('div',null,section,'explore-events');
    loadActivities().then(feed=>{
        if(!events.isConnected)return;
        const items=eligibleActivities(feed,localDay()).slice(0,4);
        if(!items.length){node('p',feed.liveMissing?'活動資料暫時連不上':'近 7 天沒有核對過的活動',events,'explore-empty');return;}
        items.forEach((item,index)=>{
            const box=action(events,'',()=>{ctx.ui.activityId=item.id;ctx.go('local-activities');},'explore-event');
            const pic=node('span',null,box,'explore-event-art');
            const img=node('img',null,pic);img.src=index%2?'assets/exhibit.png':'assets/market.png';img.alt='';
            node('strong',item.title,box);
            const meta=node('span',null,box,'explore-event-meta');
            node('span',null,meta).innerHTML=glyph('cal')+'<span>'+(item.start===item.end||!item.end?item.start:item.start+'～'+item.end)+'</span>';
            if(item.venue)node('span',null,meta).innerHTML=glyph('pin')+'<span></span>';
            if(item.venue)meta.lastElementChild.lastElementChild.textContent=item.venue;
        });
    }).catch(()=>{if(events.isConnected)node('p','活動資料暫時無法載入',events,'explore-empty');});
    const group=linkRow(section,'和朋友一起探索','',()=>ctx.go('core-group'),'explore-group');
    group.insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph('users')+'</span>');

    head('其他探索工具');
    const tools=node('div',null,section,'explore-tools');
    for(const [icon,label,route] of [['clock','時間透鏡','core-lens'],['camera','探索相機','core-camera'],
        ['star','個人化探索','core-recommend'],['window','車窗導覽','core-window'],['heart','順路公益','local-community'],['book','地方故事','local-culture']]){
        const tile=action(tools,'',()=>ctx.go(route),'explore-tool');tile.innerHTML='<span>'+glyph(icon)+'</span>'+label;
    }
}
export function mountLocal(storage,go,redraw,refreshCompanion=()=>{},databaseFactory) {
    const repo=createWorkspaceRepository(storage,databaseFactory);
    const ui={};
    let data=empty(),error=null,needsRecovery=false,ready=false;
    let pending=Promise.resolve();
    const initialize=repo.load().then(async loaded=>{
        data=loaded.data;error=loaded.error;
        if(!error&&refreshJourneys(data)){
            try{data=await repo.save(data);}catch(failure){error=failure.message;}
        }
        needsRecovery=Boolean(error?.includes('無法讀取'));
        ready=true;
    });
    // Replacing the workspace waits for edits in progress, like every other change.
    const sync=createSync({storage,current:()=>data,
        blocked:()=>!ready||needsRecovery||Boolean(ui.demoWorkspace),
        replace:next=>{
            const operation=pending.then(async()=>{ctx.set(await repo.save(next,{replace:true}),'已同步帳號裡的紀錄');});
            pending=operation.catch(()=>{});
            return operation;
        }});
    const google=createGoogleCalendar({storage,current:()=>data,blocked:()=>!ready||needsRecovery||Boolean(ui.demoWorkspace),change:edit=>ctx.change(edit)});
    let notice=null,noticeRoute='',mood='idle',timer;
    // Every new message gets a sequence number so a redraw does not replay an old toast.
    let messageSeq=0,shownSeq=0,undoSnapshot=null;
    const ctx={
        ui,repo,sync,google,go,redraw,current:()=>data,storage,
        get data(){return data;},
        get mood(){return {state:mood,copy:moods[mood]};},
        showError(message){error=message;messageSeq++;undoSnapshot=null;redraw();},
        set(next,message){
            clearTimeout(timer);data=next;needsRecovery=false;error=null;notice=message;noticeRoute=location.hash;messageSeq++;undoSnapshot=null;mood='idle';redraw();
        },
        /** A change that removes something. The toast offers 復原 for a few seconds. */
        remove(change,message){
            const before=structuredClone(data);
            return ctx.change(change,message).then(done=>{
                if(done){undoSnapshot=before;showToast(true);}
                return done;
            });
        },
        /** Any change the snackbar can take back (save, unsave, delete). */
        undoable(change,message){return ctx.remove(change,message);},
        undo(){
            const before=undoSnapshot;
            undoSnapshot=null;
            if(!before)return Promise.resolve(false);
            return ctx.change(draft=>{
                for(const key of Object.keys(draft))delete draft[key];
                Object.assign(draft,structuredClone(before));
            },'已復原');
        },
        change(change,message,event){
            if(ui.demoWorkspace){ctx.showError('示意工作區中暫停正式儲存。請先離開展示。');return Promise.resolve(false);}
            const route=location.hash;
            const operation=pending.then(async()=>{
                if(needsRecovery){redraw();return false;}
                const draft=structuredClone(data);
                try {change(draft);refreshJourneys(draft);data=await repo.save(draft);}
                catch(e){notice=null;error=e.message;messageSeq++;undoSnapshot=null;redraw();return false;}
                sync.schedule();
                error=null;notice=message;noticeRoute=route;undoSnapshot=null;
                if(message)messageSeq++;
                if(event)ctx.react(event,false);
                redraw();
                if(event&&mood===event)refreshCompanion(true);
                return true;
            });
            pending=operation.catch(()=>{});
            return operation;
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
    document.addEventListener('visibilitychange',()=>{
        if(document.hidden||!ready||needsRecovery)return;
        if(refreshJourneys(structuredClone(data)))ctx.change(d=>refreshJourneys(d),'已重新核對行程狀態');
    });
    window.addEventListener('offline',()=>{
        if(ready&&!needsRecovery&&refreshJourneys(structuredClone(data)))ctx.change(d=>refreshJourneys(d),'已撤回離線交通預估');
    });
    const update=()=>{sync.start();google.auto();};
    initialize.then(update);
    window.addEventListener('online',()=>{if(ready)update();});
    // Coming back to the app picks up what other devices saved, unless something is being filled in here.
    document.addEventListener('visibilitychange',()=>{
        const busy=document.querySelector('dialog[open]')||document.activeElement?.matches('input,textarea,select')||location.hash==='#core-camera';
        if(!document.hidden&&ready&&!busy)update();
    });
    window.addEventListener('node:companion',event=>ctx.react(event.detail));
    let toastTimer;
    function toastHost(){
        let host=document.querySelector('#node-toast');
        if(!host){
            host=document.createElement('div');
            host.id='node-toast';
            host.className='node-toast';
            host.setAttribute('role','status');
            host.setAttribute('aria-live','polite');
            // In the top layer the snackbar also shows above an open bottom sheet.
            if('popover' in host)host.popover='manual';
            document.body.append(host);
        }
        return host;
    }
    /** Messages float above the bottom navigation, so they are seen wherever the page is scrolled. */
    function setToast(host,visible){
        host.hidden=!visible;
        // Inside an open sheet the snackbar must be part of it, or the modal makes 復原 untappable.
        const sheet=[...document.querySelectorAll('dialog[open]')].at(-1)??document.body;
        if(visible&&host.parentElement!==sheet){
            if(host.popover&&host.matches(':popover-open'))host.hidePopover();
            sheet.append(host);
        }
        if(!host.popover)return;
        if(host.matches(':popover-open'))host.hidePopover();
        if(visible)host.showPopover();
    }
    function showToast(force=false){
        if(!force&&shownSeq===messageSeq)return;
        shownSeq=messageSeq;
        const host=toastHost();
        clearTimeout(toastTimer);
        const text=error??notice;
        host.replaceChildren();
        if(!text){setToast(host,false);return;}
        host.dataset.kind=error?'error':'notice';
        host.setAttribute('role',error?'alert':'status');
        node('span',text,host);
        if(undoSnapshot&&!error)action(host,'復原',()=>{setToast(host,false);ctx.undo();},'node-toast-action');
        // Notices leave on their own; only errors wait to be closed.
        if(error)action(host,'關閉',()=>setToast(host,false),'node-toast-close').setAttribute('aria-label','關閉訊息');
        setToast(host,true);
        if(!error)toastTimer=setTimeout(()=>{setToast(host,false);undoSnapshot=null;},undoSnapshot?6000:3500);
    }
    function alert(parent) {
        if(error)node('p',error,parent,'node-error').setAttribute('role','alert');
        if(!error&&(!notice||noticeRoute!==location.hash))return;
        showToast();
    }
    function render(parent,page) {
        persistDemo(storage,ui);
        const [title,subtitle,build]=sections[page];
        parent.classList.add('node-local');
        // These pages draw their own top bar (back, title, one action), like the approved mockups.
        if(['local-story','local-favorites','local-activities','local-time','local-tasks','core-window','core-recommend','local-announcement'].includes(page)){
            parent.classList.add('page-own-top');alert(parent);build(parent,ctx);return;}
        if(page==='core-local-places'){parent.classList.add('corridor-page');alert(parent);build(parent,ctx);return;}
        if(page==='core-companion'){
            alert(parent);
            if(subtitle)node('p',subtitle,parent,'activity-intro');
            build(parent,ctx);return;
        }
        // Secondary pages share one compact bar: back, title, nothing repeated from the brand header.
        parent.classList.add('page-own-top','page-compact');
        // One page top everywhere: back, a large title, and nothing explaining the page under it.
        const art={'core-journeys':'plan-settings-art','core-lens':'corridor-railway','core-lens-active':'plan-route-art'}[page]??'';
        pageTop(parent,ctx,title,{fallback:sectionOwner(page),lead:page==='core-demo'?subtitle:'',art});
        const design={'core-welcome':'setup','local-settings':'setup','local-commute':'setup','core-lens':'journey','core-lens-route':'journey',
            'core-lens-active':'journey','core-journeys':'journey','core-group':'explore','core-group-local':'explore','local-calendar':'calendar',
            'local-calendar-import':'calendar','core-city':'city','local-companion':'city'}[page];
        if(design)parent.dataset.design=design;
        alert(parent);
        if(page==='core-lens-active')build(parent,ctx,host=>drawCompanion(host,data,ctx.mood,()=>ctx.react('tap')));
        else build(parent,ctx);
    }
    function enhance(parent,page,recommendHome) {
        if(page==='home'){today(parent,ctx,recommendHome);return;}
        if(page==='map'){
            parent.classList.add('node-local','corridor-page');
            localPlaces(parent,ctx);
            return;
        }
        if(!['user','passport','explore'].includes(page))return;
        const section=node('section',null,parent,'node-local node-entrance');
        if(page==='user'){
            const personal=parent.querySelector('.profile-page');
            const heading=personal?.querySelector('h2');
            if(heading&&data.profile.name)heading.textContent=data.profile.name+'的節點';
            alert(section);
            const counts=node('div',null,section,'user-stats');
            for(const [label,value,route] of [['站點印章',collection(data.visits).size+'/'+stations.length,'local-passport'],['我的收藏',new Set([...data.favorites.map(f=>f.place),...data.stationBookmarks]).size,'local-favorites'],['我的行程',data.journeys.length,'core-journeys']]){
                const tile=action(counts,'',()=>go(route),'user-stat');
                node('strong',String(value),tile);node('span',label,tile);
            }
            const group=(title,rows)=>{
                const box=node('section',null,section,'user-group');
                node('h3',title,box);
                for(const [key,icon,sub] of rows){
                    const row=linkRow(box,sections[key][0],sub,()=>go(key),'user-row');
                    row.insertAdjacentHTML('afterbegin','<span class="row-icon">'+glyph(icon)+'</span>');
                }
                return box;
            };
            group('行程與提醒',[['local-commute','train','設定常用出發地與目的地'],['local-calendar','cal','匯入或新增要守住的行程'],['core-reminders','clock','行程提醒與通知權限']]);
            const saved=group('收藏',[['local-favorites','bookmark','收藏的地方與活動']]);
            if(data.stationBookmarks.length){
                const ids=[...data.stationBookmarks];
                const list=node('div',null,saved,'user-stations');
                node('p','收藏站點',list,'node-note');
                loadPlaceData().then(catalog=>{
                    if(!list.isConnected)return;
                    for(const id of ids){
                        const station=[...catalog.rail,...catalog.bus].find(row=>row.id===id);
                        action(list,station?.name??id,()=>{ui.placeStation=id;go('map');},'place-pill');
                    }
                    action(list,'清除站點收藏',()=>ctx.change(d=>{d.stationBookmarks=[];},'已清除站點收藏'),'node-text');
                }).catch(()=>{if(list.isConnected)node('p','站點名稱暫時無法載入',list,'node-note');});
            }
            group('帳號與設定',[['local-account','users','用 Google 登入，在其他裝置同步紀錄'],['local-settings','sliders','頭像、暱稱、興趣與預設路線'],['core-install','external','加到主畫面與通知測試']]);
            group('資料與隱私',[['local-backup','folder','備份與還原這台裝置的資料'],['core-gaps','task','哪些景點還缺營業時間、費用等資料'],['local-privacy','shield','隱私說明與使用條款']]);
        } else if(page==='passport'){
            // Stamps and badges earned since the last look are stamped in once; sample workspaces are left alone.
            if(!ui.demoWorkspace){
                const stamps=freshOf('stamps',[...collection(data.visits)]),medals=freshOf('medals',earnedBadges(data.visits).map((row,index)=>String(index)));
                let order=0;
                for(const el of parent.querySelectorAll('.stamp:not(.locked)'))if(stamps.has(el.dataset.record))playStamp(el,order++);
                for(const el of parent.querySelectorAll('.badge-slot:not(.locked)'))if(medals.has(el.dataset.badge))playStamp(el,order++);
            }
            routeRecords(parent.querySelector('.records'),ctx);
            const tiles=node('div',null,section,'passport-tools');
            for(const [icon,label,route] of [['book','日誌','local-journal'],['share','分享','local-share'],['city','小城市','core-city'],['flag','任務','local-tasks']]){
                const tile=action(tiles,'',()=>go(route),'passport-tool');tile.innerHTML=glyph(icon)+'<span>'+label+'</span>';
            }
            const more=node('div',null,section,'passport-links');
            node('h3','更多紀錄',more);
            for(const key of ['local-story','local-history','local-checkin','core-stats','local-memory'])
                linkRow(more,sections[key][0],'',()=>go(key));
        } else {
            exploreMagazine(section,ctx);

        }
    }
    return {
        render,enhance,initialize,
        get ready(){return ready;},
        get mood(){return ctx.mood;},
        selectStation(id){ui.placeStation=id;},
        openPlace(station,id){ui.placeStation=station;ui.focusPlace=id;go('map');},
        bookmark:(host,place)=>BookmarkButton(host,ctx,place),
        get calendarPlan(){return ui.calendarPlan;},
        clearCalendarPlan(){ui.calendarPlan=null;},
        greet:()=>ctx.react('tap'),
        get data(){return data;},
        passportState:()=>{
            const complete=earnedBadges(data.visits);
            return {collected:collection(data.visits),total:stations.length,complete,enabled:true};
        },
        openStamp(id) {
            ui.stamp=id;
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

export function sectionOwner(page){
    if(['core-local-places','core-atlas'].includes(page))return 'map';
    if(['core-demo','core-journeys','core-welcome','core-lens','core-lens-route','core-lens-active','core-companion'].includes(page))return 'home';
    if(['core-recommend','local-activities','local-culture','local-time','core-window','core-group','core-group-local','core-camera','local-community','local-community-detail','local-announcement'].includes(page))return 'explore';
    if(['local-history','local-checkin','local-tasks','local-story','local-share','local-passport','local-memory','local-journal','core-city','core-stats'].includes(page))return 'passport';
    return 'user';
}
