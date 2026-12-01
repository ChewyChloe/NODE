import {registerPwa} from './core/pwa.js';
import {profileAvatar} from './local/avatar.js';
import {statePanel,withStateTimeout} from './core/state-panel.js';
import {drawCompanion} from './local/personal.js';
import {paintCompanion} from './local/companion-view.js';
import {mountLocal,localRoutes} from './local/session.js';
import {mountPlanning,planningRoutes} from './planning/session.js';
import {nav,header,navigation} from './components.js';
import {home} from './home.js';
import {map} from './map.js';
import {explore} from './explore.js';
import {passport,passportStops} from './passport.js';
import {profile} from './profile.js';
import {searchCatalog} from './model.js';
import {loadCatalog} from './repository.js';
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
let station = 1, transport = '火車沿線', category = '全部';
const mode = () => {
 const key=location.hash.slice(1);
 return nav.some(([name])=>name===key)||planningRoutes.includes(key)||localRoutes.includes(key)?key:'home';
};
const show = (title, message) => {
 document.querySelector('#detail').textContent = title;
 document.querySelector('#message').textContent = message;
 dialog.showModal();
};

let catalog;
let saved;
let storage;
try { storage = window.localStorage; } catch { storage = null; }
const screens = {home,map,explore,passport,user:profile};

const local = mountLocal(storage,go,()=>{if(catalog)render();},updateCompanions);
function updateCompanions(animate=false){
 for(const host of app.querySelectorAll('[data-companion]'))
    paintCompanion(host,local.data.profile.role,local.mood,{animate});
}
const planning = mountPlanning(() => { if (catalog) render(); }, () => ({...local.data.profile,calendarPlan:local.calendarPlan}));

function render() {
    const page = mode();
    saved = new Set(local.data.stationBookmarks);
    app.dataset.page = page;
    const offline = navigator.onLine ? '' : '<div data-offline></div>';
    app.innerHTML = `${header(page)}${offline}<div class="screen ${page}">${screens[page]?.({station,transport,category,saved,catalog,passportState:local.passportState()}) ?? ''}</div>${navigation(page==='core-local-places'?'explore':page)}<p class="specimen" role="status">${page==='core-local-places'?'地方與站點為靜態資料・即時交通待確認':'示意資料・交通、活動與探索紀錄為模擬資料'}</p>`;
 const offlineSlot=app.querySelector('[data-offline]');
 if(offlineSlot)statePanel(offlineSlot,{type:'offline',mode:'banner',
    actions:[{label:'重新連線',run:()=>location.reload()}],
    details:[['即時交通最後更新','無可用資料'],['天氣最後更新','無可用資料']]});
 const host = app.querySelector('.screen');
 if(localRoutes.includes(page)) local.render(host,page);
 else if(planningRoutes.includes(page)) {
    planning.render(host,page);
    if(['plan-active','plan-replan'].includes(page))drawCompanion(host,local.data,local.mood,local.greet);
 }
 else { planning.enhance(host,page); local.enhance(host,page); }
 updateCompanions();
 for(const button of app.querySelectorAll('[data-action=profile]')){
    button.append(profileAvatar(local.data.profile,button.classList.contains('profile-avatar-large')));
    button.setAttribute('aria-label','更換大頭貼');
 }
 const labels = {notifications:'通知',save:'收藏站點',filters:'地圖篩選'};
 for (const [key,label] of Object.entries(labels)) {
  const el = app.querySelector(`[data-action="${key}"]`);
  if (el) el.setAttribute('aria-label',label);
 }
 const bookmark = app.querySelector('[data-action="save"]');
 if(bookmark) bookmark.setAttribute('aria-pressed', String(saved.has(station)));
 app.querySelectorAll('[data-badge]').forEach((el,i)=>el.setAttribute('aria-label',local.openBadge(i).title));
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)app.querySelectorAll('[data-companion-image][data-motion]').forEach(image=>image.removeAttribute('data-motion'));
});
function go(page) {
 if(mode()===page) render(); else location.hash=page;
}
window.addEventListener('hashchange', () => { if (catalog) render(); window.scrollTo(0,0); });

window.addEventListener('offline', () => { if (catalog) render(); });
window.addEventListener('online', () => { if (catalog) render(); });
app.addEventListener('input', event => {
    if (event.target.id !== 'search') return;
    const results = document.querySelector('#results');
    const term = event.target.value.trim();
    results.hidden = !term;
    results.replaceChildren();
    const matches = searchCatalog(catalog, term);
    for (const {kind,id,title} of matches) {
        const result = document.createElement('button');
        result.type = 'button';
        result.dataset[kind] = id;
        result.textContent = title;
        results.append(result);
    }
    if(term&&!matches.length)statePanel(results,{type:'empty_search',actions:[
        {label:'調整搜尋條件',run:()=>event.target.focus()},
        {label:'清除篩選',run:()=>{event.target.value='';results.hidden=true;results.replaceChildren();event.target.focus();}}
    ]});
});
async function start() {
    try {
        catalog = await withStateTimeout(loadCatalog);
    } catch {
        app.replaceChildren();
        statePanel(app,{type:'error',mode:'full',actions:[
            {label:'重新載入',primary:true,run:()=>location.reload()},
            {label:'返回上一頁',run:()=>history.back()}
        ]});
        return;
    }
    render();
    registerPwa();
}

function persist() {
    local.updateStations(saved);
}
app.addEventListener('click',event=>{
 if (!catalog) return;
 const {stations,modes,cats,cards}=catalog;
 const control = event.target.closest('button');
 if(!control) return;
 if(control.closest('.home-companion')){local.greet();return;}
 const {action,station:stop,transport:vehicle,category:tag,card,record,badge}=control.dataset;
 if(stop!==undefined){station=Number(stop);go('map');return;}
 if(vehicle!==undefined){transport=modes[Number(vehicle)][0];render();return;}
 if(tag!==undefined){category=cats[Number(tag)][0];render();return;}
 if(card!==undefined){const [title,,,first,second]=cards[Number(card)];show(title,`${first}・${second}（介面示意）`);return;}
 if(record!==undefined){const i=Number(record);const ids=['taipei','yingge',null,null,'zhongli'];
     if (ids[i] && local.passportState().collected.has(ids[i])) local.openStamp(i);
     else show(passportStops[i],'這個站點的印章尚未解鎖。');
     return;}
 if(badge!==undefined){const {title,message}=local.openBadge(Number(badge));show(title,message);return;}
 switch(action){
  case 'yingge': station=1;go('map');break;
  case 'explore': category='全部';go('explore');break;
  case 'profile': go('local-avatar');break;
  case 'passport': go('passport');break;
  case 'save': if(saved.has(station)) saved.delete(station);else saved.add(station);persist();render();app.querySelector('[data-action="save"]').focus();break;
  case 'clear-saved': saved.clear();persist();render();document.querySelector('[aria-current=page]').focus();break;
  case 'filters':show('地圖篩選','使用搜尋列下方的火車沿線、公車、U-Bike 或步行切換顯示。');break;
  case 'notifications':show('通知',local.notifications());break;
  case 'task':go('local-tasks');break;
  case 'schedule':show('下一個行程', `${catalog.snapshot.journey.time} ${catalog.snapshot.journey.title}（示意）。`);break;
  case 'more':category='散步';render();break;
  case 'stat-pin': go('local-passport');break;
  case 'stat-task': case 'stat-star': go('local-tasks');break;
  default:break;
 }
});

start();
