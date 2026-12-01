import {icon} from './icons.js';
import {button} from './components.js';
const profile = ({saved,catalog:{stations}}) => `<section class="profile-page">${button('','profile','profile-avatar-button profile-avatar-large')}<h2>我的節點</h2><p>收藏站點與旅途紀錄</p>${button('查看我的護照','passport')}${saved.size?`<h2>收藏站點</h2>${[...saved].map(i=>`<button class="saved-item" data-station="${i}">${icon('pin')}${stations[i]}</button>`).join('')}${button('清除收藏','clear-saved')}`:'<p>收藏的站點會顯示在這裡。</p>'}</section>`;

export { profile };
