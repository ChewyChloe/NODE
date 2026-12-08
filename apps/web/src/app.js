import {calendarPlanCurrent} from './planning/handoff.js';
import {registerPwa} from './core/pwa.js';
import {profileAvatar} from './local/avatar.js';
import {statePanel} from './core/state-panel.js';
import {drawCompanion} from './local/personal.js';
import {paintCompanion} from './local/companion-view.js';
import {mountLocal,localRoutes,sectionOwner} from './local/session.js';
import {mountPlanning,planningRoutes} from './planning/session.js';
import {nav,header,navigation} from './components.js';
import {home} from './home.js';
import {explore} from './explore.js';
import {passport} from './passport.js';
import {profile} from './profile.js';
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const mode = () => {
 const key=location.hash.slice(1);
 return nav.some(([name])=>name===key)||planningRoutes.includes(key)||localRoutes.includes(key)?key:'home';
};
const show = (title, message) => {
 document.querySelector('#detail').textContent = title;
 document.querySelector('#message').textContent = message;
 dialog.showModal();
};

const designPreview=new URLSearchParams(location.search).get('design-board')==='1';
let storage;
if(designPreview){
    const draftStorage=new Map();
    storage={getItem:key=>draftStorage.get(key)??null,setItem:(key,value)=>draftStorage.set(key,value),
        removeItem:key=>draftStorage.delete(key)};
    document.body.removeAttribute('data-planning');
    document.body.removeAttribute('data-local-ocr');
}else try { storage = window.localStorage; } catch { storage = null; }
const screens = {home,explore,passport,user:profile};

const local = mountLocal(storage,go,()=>{render();},updateCompanions,designPreview?null:undefined);
function updateCompanions(animate=false){
 for(const host of app.querySelectorAll('[data-companion]'))
    paintCompanion(host,local.data.profile.role,local.mood,{animate});
}
const planning = mountPlanning(() => { render(); }, () => ({...local.data.profile,calendarPlan:local.calendarPlan,clearCalendarPlan:local.clearCalendarPlan,events:local.data.events,announcementDrafts:local.data.announcementDrafts}));

function render() {
    if(!local.ready)return;
    if(!calendarPlanCurrent(window.nodePlanningContext?.trip?.calendarPlan,local.data.events))window.nodePlanningContext=null;
    const page = mode();
    app.dataset.page = page;
    const offline = navigator.onLine ? '' : '<div data-offline></div>';
    app.innerHTML = `${header(page)}${offline}<div class="screen ${page}">${screens[page]?.({passportState:local.passportState()}) ?? ''}</div>${navigation(localRoutes.includes(page)?sectionOwner(page):planningRoutes.includes(page)?'home':page)}<p class="specimen" role="status">${'即時交通待確認'}</p>`;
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
 else { planning.enhance(host,page); local.enhance(host,page,designPreview?null:planning.recommendHome,designPreview); }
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
 app.querySelectorAll('[data-badge]').forEach((el,i)=>el.setAttribute('aria-label',local.openBadge(i).title));
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)app.querySelectorAll('[data-companion-image][data-motion]').forEach(image=>image.removeAttribute('data-motion'));
});
function go(page) {
 if(mode()===page) render();
 else {history.pushState({nodeFrom:mode()},'', '#'+page);render();window.scrollTo(0,0);}
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0,0); });

window.addEventListener('node:resume',()=>{
    if(!['core-camera','local-backup'].includes(mode()))render();
});
window.addEventListener('offline', () => { render(); });
window.addEventListener('online', () => { render(); });
app.addEventListener('click',event=>{
 const control = event.target.closest('button');
 if(!control) return;
 if(control.closest('.home-companion')){local.greet();return;}
 const {action,record,badge}=control.dataset;
 if(record!==undefined){
     if(local.passportState().collected.has(record))local.openStamp(record);
     else show('站點印章','這個站點的印章尚未解鎖。');
     return;
 }
 if(badge!==undefined){const {title,message}=local.openBadge(Number(badge));show(title,message);return;}
 switch(action){
  case 'companion-back': if(history.state?.nodeFrom)history.back();else go(mode()==='local-activities'?'explore':'home');break;
  case 'yingge': local.selectStation('yingge');go('map');break;
  case 'profile': go('local-avatar');break;
  case 'passport': go('passport');break;
  case 'notifications':show('通知',local.notifications());break;
  case 'schedule':go('local-calendar');break;
  case 'stat-pin': go('local-passport');break;
  case 'stat-task': case 'stat-star': go('local-tasks');break;
  default:break;
 }
});

local.initialize.then(render);
if(!designPreview)registerPwa();
