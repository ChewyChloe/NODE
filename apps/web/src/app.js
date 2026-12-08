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

let renderedPage=null;
/** Remember the focused control so a redraw of the same page does not throw keyboard users to the top. */
function focusKey(){
    const el=document.activeElement;
    if(!el||el===document.body||!app.contains(el))return null;
    if(el.name)return {name:el.name,tag:el.tagName};
    if(el.tagName==='BUTTON')return {text:el.textContent.trim(),tag:'BUTTON'};
    return null;
}
function restoreFocus(key){
    if(!key)return;
    const match=key.name?app.querySelector(`${key.tag}[name="${CSS.escape(key.name)}"]`)
        :[...app.querySelectorAll('button')].find(el=>el.textContent.trim()===key.text);
    match?.focus({preventScroll:true});
}
const routeNames={home:'今天',map:'地圖',explore:'探索',passport:'我的護照',user:'我的'};
function render() {
    if(!local.ready)return;
    const keep=mode()===renderedPage?focusKey():null;
    if(!calendarPlanCurrent(window.nodePlanningContext?.trip?.calendarPlan,local.data.events))window.nodePlanningContext=null;
    const page = mode();
    app.dataset.page = page;
    const offline = navigator.onLine ? '' : '<div data-offline></div>';
    app.innerHTML = `${header(page)}${offline}<div class="screen ${page}">${screens[page]?.({passportState:local.passportState()}) ?? ''}</div>${navigation(localRoutes.includes(page)?sectionOwner(page):planningRoutes.includes(page)?'home':page)}<p class="specimen" role="status">${'即時交通待確認'}</p>`;
 const offlineSlot=app.querySelector('[data-offline]');
 if(offlineSlot)statePanel(offlineSlot,{type:'offline',mode:'banner',title:'目前離線',
    description:'本機紀錄仍可使用；交通與天氣待確認。',
    actions:[{label:'重新檢查',run:()=>{if(navigator.onLine)render();else show('仍然離線','裝置還沒有連上網路。連線後會自動更新。');}}]});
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
 // Page name for the tab, history and screen readers.
 const heading=app.querySelector('.screen .node-section-head h2, .screen .plan-hero h2, .screen .plan-result-heading h2');
 const name=routeNames[page]??heading?.textContent.trim()??'';
 document.title=name?name+'・節點':'節點';
 if(page===renderedPage)restoreFocus(keep);
 else if(renderedPage!==null){
    // On a new page, move focus to its title so the change is announced.
    const target=heading??app.querySelector('header h1');
    if(target){target.tabIndex=-1;target.focus({preventScroll:true});}
 }
 renderedPage=page;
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
  case 'conditions':show('為什麼顯示「待確認」？','即時交通與天氣的來源目前沒有提供可核對的資料，可能是服務尚未連線，不是你的操作問題。節點不會把沒核對過的班次或天氣當成真的。搭車前請查臺鐵、高鐵或公車的官方資訊；也可以到「行程設定」用示意行程練習。');break;
  case 'schedule':go('local-calendar');break;
  case 'stat-pin': go('local-passport');break;
  case 'stat-task': case 'stat-star': go('local-tasks');break;
  default:break;
 }
});

local.initialize.then(render);
if(!designPreview)registerPwa();
