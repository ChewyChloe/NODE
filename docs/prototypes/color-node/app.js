const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const ink = '#131638';
const paths = {
 home:'M3 11 12 3l9 8v10h-6v-6H9v6H3z', map:'m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15', explore:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-6-4-2 6-6 2 2-6z', passport:'M5 3h14v18H5zM12 7l1.3 3 3.2.3-2.4 2 .7 3.2-2.8-1.7-2.8 1.7.7-3.2-2.4-2 3.2-.3z', user:'M17 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM3 21v-2c0-7 18-7 18 0v2z',
 bell:'M3 18h18l-3-4V9a6 6 0 0 0-12 0v5zm6 1a3 3 0 0 0 6 0', search:'M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-2 6 6 6', filter:'M2 5h20M2 12h20M2 19h20M8 2v6m8 1v6m-6 1v6', train:'M5 18V5q0-2 3-2h8q3 0 3 2v13zM5 12h14M8 15h1m6 0h1M8 18l-3 4m11-4 3 4', bus:'M3 18V6q0-2 3-2h12q3 0 3 2v12zM4 12h16M7 15h1m8 0h1M6 18v3m12-3v3', bike:'M8 17a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm16 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 17l5-9 6 9H4m8-13h4l4 13M7 8h5', walk:'M13 3h.1m-6 19 4-8 3 3 3 5M5 13l4-5 4-1 5 6m-7 1 2-7', clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 6v6l4 2', flag:'M4 22V3q4-3 8 0t8 0v10q-4 3-8 0t-8 0', cal:'M3 5h18v16H3zM7 2v6m10-6v6M3 10h18', pin:'M12 22S3 12 3 8a9 9 0 1 1 18 0c0 4-9 14-9 14zM12 8h.1', save:'M6 3h12v18l-6-4-6 4z', star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z', bag:'M4 7h16l1 14H3zM8 8V5a4 4 0 0 1 8 0v3', museum:'m2 8 10-6 10 6zM5 9v9m7-9v9m7-9v9M2 18h20v4H2z', cup:'M3 7h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6zm14 2h3a3 3 0 0 1 0 6h-3M2 21h20', check:'m4 12 5 5L21 5', task:'M8 4H4v17h16V4h-4M8 2h8v5H8zm0 11 3 3 5-6'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const svg = (body, box='0 0 300 200', cls='art') => `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${body}</svg>`;
const eyes = `<ellipse cx="0" cy="0" rx="17" ry="11" fill="white"/><ellipse cx="43" cy="3" rx="17" ry="11" fill="white"/><circle cx="-7" cy="-1" r="9" fill="${ink}"/><circle cx="36" cy="2" r="9" fill="${ink}"/>`;
const smile = `<path d="M9 17q12-3 24 0 2 19-12 19T9 17" fill="${ink}"/><path d="M14 33q7-11 16-3-5 10-16 3" fill="#ff67ad"/>`;
const cloud = (x,y,scale=1,color='#fffdf9') => `<path transform="translate(${x} ${y}) scale(${scale})" d="M12 29C-5 29-4 10 13 11 14-2 36-5 43 9c16-4 24 20 7 20Z" fill="${color}"/>`;
const skyline = `<path fill="#b6a5fc" d="M0 200v-22l14-12 12 9v-22h24v18h18v-47l12-8 8 11v23h28v-16h23v18h22v-52h18v-22h8l4-24 4 24h8v22h9v63h14v-11h18v-22h21v25h10v-8h25v62Z"/>`;
const buddy = (color='#91da55',bag=true) => `<path fill="${color}" d="M40 200Q33 166 53 138C28 123 12 89 28 80q18-12 26 17l9 17C54 46 94 16 134 23q57 8 62 55 46-8 56 43 36 15 30 79Z"/><g transform="translate(124 92)">${eyes}${smile}</g>${bag?'<path d="M75 130q54 38 136 35" stroke="#fff4de" stroke-width="12" stroke-linecap="round" fill="none"/><rect x="154" y="148" width="75" height="43" rx="14" fill="#ffdf00" transform="rotate(-10 154 148)"/><circle cx="199" cy="166" r="5" fill="#171738"/>':''}`;
const heroBuddy = svg(`
<path fill="#447dfa" d="M85 144C54 112 81 48 141 22 210-17 297-2 337 57c60-51 174-38 210 42v117H149l-26-56q-25 6-38-16Z"/>
<g fill="#bba8fa"><path d="M0 372v-37l19-20 18 13v-34h28v19h19v-47l18-20 21 17v17h20v-48l24-23 25 28v135Z"/><path d="M442 372V198h17V129l5-8-2-10 14-11 3-27h3l2 27 15 10-3 11 5 9v77h18v-18h24v27h11v156Z"/></g>
${cloud(122,53,1.58)}
<path fill="#91db58" d="M151 372q-5-46 30-79c-42-16-76-70-73-102 0-29 32-43 52-22 12 12 15 33 29 48-3-40 9-78 37-107 61-66 171-29 166 44 56-8 88 29 80 72 57 28 65 95 49 146Z"/>
<g transform="translate(269 193) scale(1.78)">${eyes}${smile}</g>
<path d="M195 250q65 51 172 66" stroke="#fff7e8" stroke-width="16" stroke-linecap="round" fill="none"/>
<path d="M330 286l92-18q16-2 21 16l6 25q10 32-25 39l-45 11q-43 9-51-29l-6-24q-2-15 8-20Z" fill="#ffda00"/><circle cx="391" cy="322" r="8" fill="${ink}"/>
`, '0 0 550 372');

const blob = (color='#fa72b7') => svg(`<path d="M10 200q-9-69 50-81 1-56 63-56 60-4 73 48 63-9 88 38l16 51Z" fill="${color}"/><g transform="translate(113 134)">${eyes}</g>`);
const starArt = svg(`<path d="M151 32q9-16 21 0l26 41 51 6q18 2 10 17l-35 38 9 52q1 13-16 9l-53-23-48 24q-17 4-15-15l6-46-36-36q-10-15 8-19l55-8Z" fill="#ffdd00"/><path d="m139 122q7-15 16 0m21-4q8-15 18 0" stroke="${ink}" stroke-width="5" stroke-linecap="round" fill="none"/><g transform="translate(143 111)">${smile}</g>`);
const pottery = svg(`<path d="M0 200Q144 120 300 151v49Z" fill="#ffdf00"/><path d="M98 31c-28-22 75-24 61-3-13 13-2 19 10 27 61 38 49 117-7 128-62 15-113-24-106-71 3-24 17-43 42-56q11-9 0-25Z" fill="#fff4e5"/><path d="M58 131q14-15 28-2t26 0 27 0 27 0 29 0" fill="none" stroke="#7394ff" stroke-width="16"/><path d="M103 81q8-15 16 0m20-1q8-14 16 1" stroke="${ink}" stroke-linecap="round" fill="none" stroke-width="5"/><path d="M119 92h20q0 21-10 21t-10-21" fill="${ink}"/><path d="M171 111h109q15 0 10 14-8 41-37 51 7 11-3 12h-52q-13-1-7-11-28-16-31-54-1-12 11-12Z" fill="#2376fc"/><g transform="translate(205 138) scale(.85)">${eyes}</g><path d="M25 143q-17-7-4-14 27-7 34 4 0 5-7 9 1 9 10 16 10 12 3 28-9 14-38 9-16-2-13-19 1-11 11-20Z" fill="#fff4e5"/>`);
const trainArt = svg(`${cloud(32,20,.8)}${cloud(203,15,.75)}<g transform="rotate(-8 150 105)"><rect x="18" y="72" width="215" height="88" rx="22" fill="#fffbef"/><path d="M186 73q58-5 77 51 11 27-14 35h-59Z" fill="#fff"/><path d="M24 128h239v20H24Z" fill="#b6ed43"/><path d="M192 84q45-6 56 29h-57Z" fill="#3579fa"/><rect x="32" y="83" width="29" height="34" rx="5" fill="#18368c"/><rect x="70" y="83" width="29" height="34" rx="5" fill="#18368c"/><rect x="108" y="83" width="29" height="34" rx="5" fill="#18368c"/><path d="M153 81h21v54h-21z" fill="#c0deff"/><circle cx="63" cy="158" r="13" fill="${ink}"/><circle cx="183" cy="158" r="13" fill="${ink}"/></g>`);
const landscape = (kind) => svg(`${skyline}${cloud(43,31,.7,'#478cff')}<path d="M0 138q30-32 58 0 18-29 64 3l178 4v55H0Z" fill="#94df53"/>${kind==='river'?'<path d="M18 146q145-120 263-8" fill="none" stroke="#9582ee" stroke-width="10"/><path d="M0 154h300v46H0Z" fill="#458cff"/><path d="m66 196 234-51m-211 49v-8m35 2v-9m40 1v-9m43-3v-9" stroke="#fff" stroke-width="6"/>':kind==='market'?'<path d="M40 109h179v91H40Z" fill="#a65055"/><path d="M31 118l32-47h132l35 47q-17 25-42 0-25 28-46 0-22 28-44 0-22 25-44 0Z" fill="#ff71b6"/><path d="M82 73h26l-6 51H57zm65 0h27l15 51h-43z" fill="#fff4e5"/>':'<path d="M43 138V95l18-6 7 44Z" fill="#ed746f"/><path d="M14 153l55-42 50 27v62H14Z" fill="#fff4e5"/><path d="M4 159l65-57 61 42-61-16Z" fill="#ff70ae"/><path d="M104 200v-68l72-48 62 47v69Z" fill="#fff4ec"/><path d="m91 140 81-63 85 64-78-32Z" fill="#ff75b4"/><path d="M140 146h18v23h-18zm43 0h18v23h-18z" fill="#8c7dcf"/>'}`);
const logo = svg(`<path fill="#ff69b4" d="M30 2C10 2 3 14 3 28q0 14 24 40 4 4 8 0 23-25 23-40C58 12 47 2 30 2Z"/><ellipse fill="#fff" cx="30" cy="27" rx="15" ry="14"/><circle cx="24" cy="27" r="3.6" fill="${ink}"/><circle cx="36" cy="27" r="3.6" fill="${ink}"/>`, '0 0 61 72','logo');
const avatar = svg(`<circle cx="50" cy="50" r="50" fill="#d1f744"/><path d="M0 56q50-30 100 0a50 50 0 0 1-100 0Z" fill="#52c783"/><g transform="translate(36 53) scale(.63)">${eyes}</g>`, '0 0 100 100','avatar');
const stations = ['萬華','鶯歌','山佳','鳳鳴','中壢'];
const stationInfo = ['老街・寺廟・在地美食','陶瓷小鎮・手作・老街','河岸・鐵道・散步','街區・日常・慢走','市場・街景・小吃'];
const nav = [['home','今天'],['map','地圖'],['explore','探索'],['passport','護照'],['user','我的']];
let station = 1, transport = '火車沿線', category = '全部';
const saved = new Set();
const mode = () => nav.some(([name]) => name === location.hash.slice(1)) ? location.hash.slice(1) : 'home';
const show = (title, message) => {
 document.querySelector('#detail').textContent = title;
 document.querySelector('#message').textContent = message;
 dialog.showModal();
};
const button = (label, action, cls='dark') => `<button class="${cls}" data-action="${action}">${label}</button>`;
const pill = (key,label, cls='') => `<span class="pill ${cls}">${icon(key)}${label}</span>`;
const header = page => `<div class="status" aria-label="示意狀態列"><span>11:24</span><span class="status-right"><i aria-hidden="true"><em></em><em></em><em></em><em></em></i> 4G <b>100</b></span></div><header>${logo}<h1>${page==='passport'?'我的護照':page==='user'?'我的':'節點'}</h1>${button(icon('bell'), 'notifications', 'round bell')}${button(avatar,'profile','round profile')}</header>`;
const poster = (home) => `<section class="poster ${home?'wide':''}">${pottery}<div><b>${home?'今日推薦節點':'AI 推薦探索'}</b>${home?'':'<p class="pretitle">今天適合去</p>'}<h2>${home?'鶯歌':'鶯歌晃晃'}</h2><p>${home?'陶瓷散步，剛剛好的<br>45 分鐘探索':'45 分鐘剛剛好的小探索'}</p>${button(home?'去看看 →':'看路線 →','yingge')}</div></section>`;
const home = () => `<section class="greeting">${heroBuddy}<h2>嗨！今天想<br>探索哪個節點？</h2><p>01 月 26 日（六）　11:24</p></section><div class="conditions"><span class="pill weather">${svg(cloud(1,0,1), '0 0 62 30','cloud-icon')}22°C 多雲</span>${pill('train','台鐵正常 / 預計抵達 12:54','lime')}</div>${poster(true)}<div class="twocol home-cards"><button data-action="schedule"><b>下一個行程</b><span class="bubble">${icon('cal')}</span><strong>13:00</strong><p>中壢上課</p>${blob()}</button><button data-action="passport"><b>本月探索</b><span class="bubble lime">${icon('flag')}</span><strong>6/10</strong><progress value="6" max="10" aria-label="本月探索"></progress>${starArt}</button></div>`;
const choices = (items, selected, type) => `<div class="choices ${type}">${items.map(([label,key], i)=>`<button data-${type}="${i}" aria-pressed="${label===selected}" class="${label===selected?'lime':''}">${key?icon(key):''}${label}</button>`).join('')}</div>`;
const modes = [['火車沿線','train'],['公車','bus'],['U-Bike','bike'],['步行','walk']];
const cats = [['全部',''],['市集','bag'],['展覽','museum'],['散步','walk'],['咖啡','cup'],['任務','flag']];
const marker = (key,x,y,color) => `<div class="marker" style="--x:${x}%;--y:${y}%;--marker:${color}">${icon(key)}</div>`;
const map = () => `<div class="searchline"><label>${icon('search')}<input id="search" autocomplete="off" placeholder="搜尋站點／景點／活動" aria-label="搜尋站點／景點／活動"></label>${button(icon('filter'),'filters','round lime')}</div><div class="results" id="results" hidden></div>${choices(modes,transport,'transport')}<section class="map-board" aria-label="示意地圖"><svg class="map-lines" viewBox="0 0 400 250" preserveAspectRatio="none" aria-hidden="true"><rect width="400" height="250" fill="#e3d8fa"/><path d="M-10 110q55-64 145-60T268-5M-15 153q89-31 117-97L123 0M-20 96q153 54 215 154M150 0q76 135 251 140M350 0q20 69 70 84M90 250q50-124 160-186l101-45m-235 167q101 38 212-4M263 92l-33 158" stroke="#fffaf9" stroke-width="7" fill="none"/><path d="M102 254c31-65 107 19 141-42 29-54 127-33 138-116q8-43 36-44" fill="none" stroke="#88c7fa" stroke-width="20"/><path d="M-6-4h42q11 35-42 47m5 122q29 2 33 42 28 8 24 44H0m282-255h61q-28 9-48 27-31 19-13-27" fill="#b5e579"/><path d="M20 143Q49 123 84 133T167 133T250 136T331 137q22-11 44-12" fill="none" stroke="${transport==='火車沿線'?ink:'#506df4'}" stroke-width="6" stroke-linecap="round"/></svg>${marker('museum',18,19,'#ad8cf4')}${marker('cup',82,27,'#4387f9')}${marker('flag',44,81,'#b7ee58')}${marker('bag',56,24,'#ff72b7')}<div class="map-friend">${blob('#ffdc00')}</div>${stations.map((s,i)=>`<button class="station ${i===station?'selected':''}" style="--x:${[11,30,50,69,90][i]}%;--y:${[52,55,52,55,51][i]}%" data-station="${i}" aria-pressed="${i===station}">${i===station?logo:''}<i></i><b>${s}</b></button>`).join('')}</section><section class="map-detail"><div class="map-info"><div class="thumbnail">${station===1?pottery:landscape(station===2?'river':'town')}</div><div><h2>${stations[station]}</h2><p>${stationInfo[station]}</p><div class="mini-pills">${pill('train','約12分')}${pill('walk','步行6分','lime')}${pill('clock','建議停留1–2小時')}</div></div>${button(icon('save'),'save','round bookmark '+(saved.has(station)?'lime':''))}</div>${button('去探索 →','explore','pink-cta')}</section>`;
const cards = [
 ['鶯歌陶瓷小鎮路線','town','散步','步行6分','停留40分'],
 ['大漢溪河濱散步','river','散步','步行8分','停留30分'],
 ['鶯歌週末市集','market','市集','01 月 27 日（日）','鶯歌陶瓷老街廣場'],
 ['陶藝新展：土與生活','exhibit','展覽','即日起～03 月 10 日','鶯歌陶瓷博物館'],
 ['老街咖啡小歇','coffee','咖啡','步行5分','紙巷街角']
];
const routeCard = (index, event=false) => {
 const [name,kind,,first,second] = cards[index];
 return `<button class="route-card" data-card="${index}"><b>${name}</b><div class="card-art">${kind==='exhibit'||kind==='coffee'?pottery:landscape(kind)}${index===0?pottery:index===1?starArt:index===2?blob():''}</div><div class="card-meta">${event?`<span>${icon('cal')}${first}</span><span>${icon('pin')}${second}</span>`:`${pill('walk',first)}${pill('clock',second)}${pill('flag','順路','lime')}`}</div></button>`;
};
const task = () => `<button data-action="task" class="task-band">${svg(skyline+buddy())}<div><b>今日探索任務</b><p>在鶯歌完成 3 個節點打卡</p><div class="task-progress"><progress aria-label="今日探索任務" value="2" max="3"></progress><strong>2/3</strong></div></div></button>`;
const explore = () => `${choices(cats,category,'category')}${category==='全部'?`${poster(false)}<div class="section-head"><h2>精選探索</h2>${button('看更多 →','more')}</div><div class="twocol">${routeCard(0)}${routeCard(1)}</div>${task()}<h2 class="subhead">共遊・附近活動</h2><div class="twocol">${routeCard(2,true)}${routeCard(3,true)}</div>`:category==='任務'?task():`<h2 class="subhead">${category}</h2><div class="twocol">${cards.map((item,i)=>item[2]===category?routeCard(i,i===2||i===3):'').join('')}</div>`}`;
const book = () => `<div class="passport-art">${svg(skyline+buddy('#90dc48',false))}<div class="book"><div class="book-title">${logo}<strong>節點</strong></div><span>PASSPORT</span><div class="stickers">${trainArt}${landscape('river')}${svg('<path d="M57 39h190v127H57z" fill="#ffa1d4" stroke="white" stroke-width="15"/><path d="M82 75v54m27-54v54m23-54v54m32-54v54m28-54v54m30-54v54" stroke="#ed53af" stroke-width="12"/>')}${svg(cloud(35,50,3.5))}</div></div><div class="rings"><i></i><i></i><i></i></div></div>`;
const stats = [['pin','已收集站點','6/18','lime'],['task','完成任務','12','rose'],['star','獲得徽章','4','yellow']];
const passport = () => `<p class="passport-intro">走過的站點、收集的風景，都會變成這本旅途護照。</p><div class="twocol passport-top">${book()}<div class="stats">${stats.map(([key,label,value,color])=>`<button data-action="stat-${key}"><span class="stat-icon ${color}">${icon(key)}</span><span>${label}<strong>${value}</strong></span></button>`).join('')}</div></div><section class="passport-band records"><h2>沿線紀錄</h2>${svg(skyline+cloud(20,62,.7)+cloud(101,40,.7))}<div class="record-line">${stations.map((s,i)=>`<button data-record="${i}" class="${i<3?'visited':''}"><i>${i<3?'✓':''}</i>${s}</button>`).join('')}</div></section><section class="passport-band stamps"><h2>站點印章</h2><div class="four">${[1,2,0,3].map((i,n)=>`<button data-record="${i}" class="stamp ${n===3?'locked':''}">${n===3?'?':`${n===0?pottery:landscape(n===1?'river':'town')}<b>${stations[i]}</b>`}</button>`).join('')}</div></section><section class="passport-band badges"><h2>我的徽章</h2><div class="four">${[trainArt,svg('<circle cx="106" cy="106" r="54" fill="#4767f0"/><circle cx="194" cy="106" r="54" fill="#4767f0"/><circle cx="106" cy="106" r="35" fill="#d8d4ff"/><circle cx="194" cy="106" r="35" fill="#d8d4ff"/>'),svg('<rect x="44" y="53" width="212" height="119" rx="20" fill="#3976ef"/><path d="M116 54l12-25h44l13 25" fill="#fff"/><circle cx="150" cy="111" r="45" fill="white"/><circle cx="150" cy="111" r="31" fill="#204cb9"/>'),'+'].map((art,i)=>`<button class="badge badge-${i}" data-badge="${i}">${art}</button>`).join('')}</div></section>`;
const profile = () => `<section class="profile-page">${avatar}<h2>我的節點</h2><p>收藏站點與旅途紀錄</p>${button('查看我的護照','passport')}${saved.size?`<h2>收藏站點</h2>${[...saved].map(i=>`<button class="saved-item" data-station="${i}">${icon('pin')}${stations[i]}</button>`).join('')}`:'<p>收藏的站點會顯示在這裡。</p>'}</section>`;
function render() {
 const page = mode();
 const screens = {home,map,explore,passport,user:profile};
 app.dataset.page = page;
 app.innerHTML = `${header(page)}<div class="screen ${page}">${screens[page]()}</div><nav aria-label="底部導覽">${nav.map(([key,label])=>`<a href="#${key}" ${page===key?'aria-current="page"':''}>${icon(key)}<span>${key==='home'&&page!=='home'?'首頁':label}</span></a>`).join('')}</nav><p class="specimen">介面示意・交通、活動與探索紀錄為模擬資料</p>`;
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
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
app.addEventListener('input',event=>{
 if(event.target.id!=='search') return;
 const results = document.querySelector('#results');
 const term = event.target.value.trim();
 results.hidden = !term;
 results.innerHTML = stations.map((name,i)=>name.includes(term)||stationInfo[i].includes(term)?`<button data-station="${i}">${name}</button>`:'').join('') || '<p>沒有符合的站點</p>';
});
app.addEventListener('click',event=>{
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
  case 'save': if(saved.has(station)) saved.delete(station);else saved.add(station);render();app.querySelector('[data-action="save"]').focus();break;
  case 'filters':show('地圖篩選','使用搜尋列下方的火車沿線、公車、U-Bike 或步行切換顯示。');break;
  case 'notifications':show('通知','目前沒有新的通知。');break;
  case 'task':show('今日探索任務','在鶯歌完成 3 個節點打卡，目前 2/3（示意）。');break;
  case 'schedule':show('下一個行程','13:00 中壢上課（示意）。');break;
  case 'more':category='散步';render();break;
  default:if(action?.startsWith('stat-')){const [,label,value]=stats.find(([key])=>action===`stat-${key}`);show(label,`${value}（示意紀錄）`);}
 }
});
render();
