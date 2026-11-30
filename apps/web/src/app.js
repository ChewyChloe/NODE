import {mountPlanning,planningRoutes} from './planning/session.js';
import {nav,header,navigation} from './components.js';
import {home} from './home.js';
import {map} from './map.js';
import {explore} from './explore.js';
import {passport} from './passport.js';
import {profile} from './profile.js';
import {readBookmarks,searchCatalog,writeBookmarks} from './model.js';
import {loadCatalog} from './repository.js';
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
let station = 1, transport = '火車沿線', category = '全部';
const mode = () => {
 const key=location.hash.slice(1);
 return nav.some(([name])=>name===key)||planningRoutes.includes(key)?key:'home';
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
let storageMessage = '';
const screens = {home,map,explore,passport,user:profile};

const planning = mountPlanning(() => { if (catalog) render(); });

function render() {
    const page = mode();
    app.dataset.page = page;
    const offline = navigator.onLine ? '' : '<p class="state" role="status">目前離線，可繼續使用已載入的示意資料。</p>';
    app.innerHTML = `${header(page)}${offline}<div class="screen ${page}">${screens[page]?.({station,transport,category,saved,catalog}) ?? ''}</div>${navigation(page)}<p class="specimen" role="status">示意資料・交通、活動與探索紀錄為模擬資料${storageMessage}</p>`;
 const host = app.querySelector('.screen');
 if(planningRoutes.includes(page)) planning.render(host,page);
 else planning.enhance(host,page);
 const labels = {notifications:'通知',profile:'我的',save:'收藏站點',filters:'地圖篩選'};
 for (const [key,label] of Object.entries(labels)) {
  const el = app.querySelector(`[data-action="${key}"]`);
  if (el) el.setAttribute('aria-label',label);
 }
 const bookmark = app.querySelector('[data-action="save"]');
 if(bookmark) bookmark.setAttribute('aria-pressed', String(saved.has(station)));
 app.querySelectorAll('[data-badge]').forEach((el,i)=>el.setAttribute('aria-label',['鐵道徽章','探索徽章','攝影徽章','待解鎖徽章'][i]));
}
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
    if (term && !matches.length) results.textContent = '沒有符合的站點或活動';
});
async function start() {
    try {
        catalog = await loadCatalog();
        saved = readBookmarks(storage, catalog.stations.length);
    } catch {
        const message = document.createElement('p');
        message.className = 'state';
        message.setAttribute('role', 'alert');
        message.textContent = '無法載入資料。';
        const retry = document.createElement('button');
        retry.className = 'dark';
        retry.textContent = '重新載入';
        retry.addEventListener('click', () => location.reload());
        message.append(retry);
        app.replaceChildren(message);
        return;
    }
    render();
}

function persist() {
    storageMessage = writeBookmarks(storage,saved) ? '' : '・收藏僅在此分頁暫存';
}
app.addEventListener('click',event=>{
 if (!catalog) return;
 const {stations,modes,cats,cards,stats}=catalog;
 const control = event.target.closest('button');
 if(!control) return;
 const {action,station:stop,transport:vehicle,category:tag,card,record,badge}=control.dataset;
 if(stop!==undefined){station=Number(stop);go('map');return;}
 if(vehicle!==undefined){transport=modes[Number(vehicle)][0];render();return;}
 if(tag!==undefined){category=cats[Number(tag)][0];render();return;}
 if(card!==undefined){const [title,,,first,second]=cards[Number(card)];show(title,`${first}・${second}（介面示意）`);return;}
 if(record!==undefined){const i=Number(record);show(stations[i],i<3?'沿線紀錄與站點印章示意。':'這個站點的印章尚未解鎖。');return;}
 if(badge!==undefined){const i=Number(badge);show(['鐵道徽章','探索徽章','攝影徽章','待解鎖徽章'][i],i<3?'這是護照中的收藏示意。':'完成對應探索後，會在護照中顯示。');return;}
 switch(action){
  case 'yingge': station=1;go('map');break;
  case 'explore': category='全部';go('explore');break;
  case 'profile': go('user');break;
  case 'passport': go('passport');break;
  case 'save': if(saved.has(station)) saved.delete(station);else saved.add(station);persist();render();app.querySelector('[data-action="save"]').focus();break;
  case 'clear-saved': saved.clear();persist();render();document.querySelector('[aria-current=page]').focus();break;
  case 'filters':show('地圖篩選','使用搜尋列下方的火車沿線、公車、U-Bike 或步行切換顯示。');break;
  case 'notifications':show('通知','目前沒有新的通知。');break;
  case 'task':show('今日探索任務', `在鶯歌完成 ${catalog.snapshot.task.total} 個節點打卡，目前 ${catalog.snapshot.task.current}/${catalog.snapshot.task.total}（示意）。`);break;
  case 'schedule':show('下一個行程', `${catalog.snapshot.journey.time} ${catalog.snapshot.journey.title}（示意）。`);break;
  case 'more':category='散步';render();break;
  default:if(action?.startsWith('stat-')){const [,label,value]=stats.find(([key])=>action===`stat-${key}`);show(label,`${value}（示意紀錄）`);}
 }
});

start();
