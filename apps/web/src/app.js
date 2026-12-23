import {calendarPlanCurrent} from './planning/handoff.js';
import {registerPwa} from './core/pwa.js';
import {takeInvite} from './core/group-online.js';
import {profileAvatar} from './local/avatar.js';
import {statePanel} from './core/state-panel.js';
import {drawCompanion} from './local/personal.js';
import {paintCompanion} from './local/companion-view.js';
import {mountLocal,localRoutes} from './local/session.js';
import {resolveRoute,areaOf,hubOf} from './core/hubs.js';
import {areaStrip} from './core/place-ui.js';
import {mountPlanning,planningRoutes} from './planning/session.js';
import {routes,header,navigation} from './components.js';
import {home} from './home.js';
import {conditionsMessage} from './core/home-conditions.js';
import {explore} from './explore.js';
import {passport} from './passport.js';
import {profile} from './profile.js';
takeInvite();
// A sheet opens with focus on the sheet itself: its title is announced, and no button wears a focus box nobody asked for.
const showModal=HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal=function(...args){
    showModal.apply(this,args);
    if(!this.hasAttribute('tabindex'))this.tabIndex=-1;
    this.focus({preventScroll:true});
};
// Focus boxes are for people moving with a keyboard; a finger or a mouse never leaves one behind.
const byKeys=on=>{if(on)document.documentElement.dataset.input='keys';else delete document.documentElement.dataset.input;};
addEventListener('pointerdown',()=>byKeys(false),true);
addEventListener('keydown',event=>{if(['Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)&&!/INPUT|TEXTAREA/.test(event.key==='Tab'?'':event.target.tagName))byKeys(true);},true);
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
let pendingSheet=null;
const mode = () => {
 const asked=location.hash.slice(1),key=resolveRoute(asked);
 // An old address lands on the screen that now holds its content.
 if(key!==asked)history.replaceState(history.state,'','#'+key);
 if(asked==='local-checkin')pendingSheet='checkin';
 return routes.includes(key)||planningRoutes.includes(key)||localRoutes.includes(key)?key:'home';
};
const show = (title, message) => {
 document.querySelector('#detail').textContent = title;
 document.querySelector('#message').textContent = message;
 dialog.showModal();
};

let storage;
try { storage = window.localStorage; } catch { storage = null; }
const screens = {home,explore,passport,user:profile};

const local = mountLocal(storage,go,()=>{render();},updateCompanions);
function updateCompanions(animate=false){
 for(const host of app.querySelectorAll('[data-companion]'))
    paintCompanion(host,local.data.profile.role,local.mood,{animate});
}
const planning = mountPlanning(() => { render(); }, () => ({...local.data.profile,calendarPlan:local.calendarPlan,clearCalendarPlan:local.clearCalendarPlan,events:local.data.events,announcementDrafts:local.data.announcementDrafts,openPlace:local.openPlace,bookmark:local.bookmark}));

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
    // The story studio reads its figures live. Rebuilding it for a background update (網路、交通) would throw away words being typed.
    if(page==='local-story'&&renderedPage===page&&app.querySelector('.studio'))return;
    app.dataset.page = page;
    const offline = navigator.onLine ? '' : '<div data-offline></div>';
    const area=areaOf(page),areaTab=hubOf(page)?.hub.main&&!hubOf(page).step;
    app.innerHTML = `${header(areaTab?area:page)}${offline}<div class="page-top-slot"></div><div class="screen ${page}">${screens[page]?.({passportState:local.passportState()}) ?? ''}</div>${navigation(area)}<p class="specimen" role="status">${'即時交通待確認'}</p>`;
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
 else{
    if(pendingSheet){local.sheet(pendingSheet);pendingSheet=null;}
    local.enhance(host,page,planning.recommendHome);
 }
 if(routes.includes(page))areaStrip(host,page);
 updateCompanions();
 for(const button of app.querySelectorAll('[data-action=profile]')){
    button.append(profileAvatar(local.data.profile,button.classList.contains('profile-avatar-large')));
    button.setAttribute('aria-label',page==='user'?'更換大頭貼':'我的');
 }
 const labels = {notifications:'通知',save:'收藏站點',filters:'地圖篩選'};
 for (const [key,label] of Object.entries(labels)) {
  const el = app.querySelector(`[data-action="${key}"]`);
  if (el) el.setAttribute('aria-label',label);
 }
 app.querySelectorAll('[data-badge]').forEach((el,i)=>el.setAttribute('aria-label',local.openBadge(i).title));
 // Page name for the tab, history and screen readers.
 const heading=app.querySelector('.screen .node-section-head h2, .screen .place-top h2, .screen .plan-hero h2, .screen .plan-result-heading h2');
 const name=routeNames[page]??heading?.textContent.trim()??hubOf(page)?.hub.tabs.find(([key])=>key===page)?.[1]??'';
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
 // 打卡 lives in a sheet on the passport; leaving a page closes whatever sheet it had open.
 if(resolveRoute(page)!==mode()||page==='local-checkin')local.sheet(page==='local-checkin'?'checkin':null);
 page=resolveRoute(page);
 if(mode()===page) render();
 else {history.pushState({nodeFrom:mode()},'', '#'+page);render();window.scrollTo(0,0);}
}
window.addEventListener('hashchange', () => { takeInvite();local.sheet(null);render(); window.scrollTo(0,0); });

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
  case 'taoyuan': local.selectStation('taoyuan');go('map');break;
  case 'profile': go(mode()==='user'?'local-settings':'user');break;
  case 'passport': go('passport');break;
  case 'notifications':show('通知',local.notifications());break;
  case 'conditions':show('天氣與交通狀態（桃園站）',conditionsMessage());break;
  case 'schedule':go('local-calendar');break;
  case 'stat-pin': go('local-passport');break;
  case 'stat-task': case 'stat-star': go('local-tasks');break;
  default:break;
 }
});

local.initialize.then(render);
registerPwa();
