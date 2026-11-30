import {icon} from './icons.js';
import {logo,avatar,image} from './art.js';
const nav = [['home','今天'],['map','地圖'],['explore','探索'],['passport','護照'],['user','我的']];
const button = (label, action, cls='dark') => `<button class="${cls}" data-action="${action}">${label}</button>`;
const pill = (key,label, cls='') => `<span class="pill ${cls}">${icon(key)}${label}</span>`;
const header = page => `<div class="status" aria-label="示意狀態列"><span>11:24</span><span class="fixture-label">示意</span><span class="status-right"><i aria-hidden="true"><em></em><em></em><em></em><em></em></i> 4G <b>100</b></span></div><header>${logo}<h1>${page==='passport'?'我的護照':page==='user'?'我的':'節點'}</h1>${button(icon('bell'), 'notifications', 'round bell')}${button(avatar,'profile','round profile')}</header>`;
const poster = (home) => `<section class="poster ${home?'wide':''}">${image(home?'pottery-home':'pottery-explore')}<div><b>${home?'今日推薦節點':'AI 推薦探索'}</b>${home?'':'<p class="pretitle">今天適合去</p>'}<h2>${home?'鶯歌':'鶯歌晃晃'}</h2><p>${home?'陶瓷散步，剛剛好的<br>45 分鐘探索':'45 分鐘剛剛好的小探索'}</p>${button(home?'去看看 →':'看路線 →','yingge')}</div></section>`;
const choices = (items, selected, type) => `<div class="choices ${type}">${items.map(([label,key], i)=>`<button data-${type}="${i}" aria-pressed="${label===selected}" class="${label===selected?'lime':''}">${key?icon(key):''}${label}</button>`).join('')}</div>`;

function navigation(page) {
 return `<nav aria-label="底部導覽">${nav.map(([key,label])=>`<a href="#${key}" ${page===key?'aria-current="page"':''}>${icon(key)}<span>${key==='home'&&page!=='home'?'首頁':label}</span></a>`).join('')}</nav>`;
}

export { nav, button, pill, header, poster, choices, navigation };
