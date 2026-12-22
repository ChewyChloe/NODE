import {icon} from './icons.js';
import {logo} from './art.js';
import {glyph} from './core/place-ui.js';
const nav = [['home','今天'],['map','地圖'],['explore','探索'],['passport','護照']];
// 「我的」從右上角頭像進入，不佔底部導覽。
const routes = [...nav.map(([key])=>key),'user'];
const button = (label, action, cls='dark') => `<button class="${cls}" data-action="${action}">${label}</button>`;
const pill = (key,label, cls='') => `<span class="pill ${cls}">${icon(key)}${label}</span>`;
const header = page => `<header${page==='core-companion'?' class="has-page-title"':''}>${page==='core-companion'?'<button data-action="companion-back" class="page-back is-pill" aria-label="返回">'+glyph('back')+'<span>返回</span></button>':''}${logo}<h1>${page==='core-companion'?'和旅伴聊聊':page==='passport'?'我的護照':page==='user'?'我的':'節點'}</h1>${button(icon('bell'), 'notifications', 'round bell')}${button('','profile','round profile profile-avatar-button')}</header>`;
const poster = (home) => `<section class="poster ${home?'wide':''}"><img class="art" src="assets/taoyuan/prints/01-railway-warehouse.webp" alt="" decoding="async"><div class="poster-copy"><b>${home?'地方探索':'沿線精選探索'}</b><h2>桃園</h2>${home?'<p>交通可行性待確認</p>':'<p class="poster-tags"><span>鐵道倉庫・</span><span>日式宿舍・</span><span>舊城大廟</span></p>'}${button(home?'看更多 →':'去看看 →','taoyuan')}</div></section>`;
const choices = (items, selected, type) => `<div class="choices ${type}">${items.map(([label,key], i)=>`<button data-${type}="${i}" aria-pressed="${label===selected}" class="${label===selected?'lime':''}">${key?icon(key):''}${label}</button>`).join('')}</div>`;

function navigation(page) {
 return `<nav aria-label="底部導覽">${nav.map(([key,label])=>`<a href="#${key}" ${page===key?'aria-current="page"':''}>${icon(key)}<span>${label}</span></a>`).join('')}</nav>`;
}

export { nav, routes, button, pill, header, poster, choices, navigation };
