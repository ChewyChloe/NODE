import {icon} from './icons.js';
import {logo} from './art.js';
const nav = [['home','今天'],['map','地圖'],['explore','探索'],['passport','護照'],['user','我的']];
const button = (label, action, cls='dark') => `<button class="${cls}" data-action="${action}">${label}</button>`;
const pill = (key,label, cls='') => `<span class="pill ${cls}">${icon(key)}${label}</span>`;
const header = page => `<header>${['core-companion','local-activities'].includes(page)?'<button data-action="companion-back" class="companion-back" aria-label="返回">‹</button>':''}${logo}<h1>${page==='core-companion'?'旅行小旅伴':page==='local-activities'?'沿線活動':page==='passport'?'我的護照':page==='user'?'我的':'節點'}</h1>${button(icon('bell'), 'notifications', 'round bell')}${button('','profile','round profile profile-avatar-button')}</header>`;
const poster = (home) => `<section class="poster ${home?'wide':''}"><img class="art" src="assets/pottery-poster-480.webp" srcset="assets/pottery-poster-480.webp 1x, assets/pottery-poster-720.webp 2x" alt="" decoding="async"><div class="poster-copy"><b>地方探索</b><h2>鶯歌</h2>${home?'<p>交通可行性待確認</p>':''}${button(home?'看看地方 →':'查看此地','yingge')}</div></section>`;
const choices = (items, selected, type) => `<div class="choices ${type}">${items.map(([label,key], i)=>`<button data-${type}="${i}" aria-pressed="${label===selected}" class="${label===selected?'lime':''}">${key?icon(key):''}${label}</button>`).join('')}</div>`;

function navigation(page) {
 return `<nav aria-label="底部導覽">${nav.map(([key,label])=>`<a href="#${key}" ${page===key?'aria-current="page"':''}>${icon(key)}<span>${key==='home'&&page!=='home'?'首頁':label}</span></a>`).join('')}</nav>`;
}

export { nav, button, pill, header, poster, choices, navigation };
