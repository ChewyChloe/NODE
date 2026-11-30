import {icon} from './icons.js';
import {image} from './art.js';
import {button,pill,choices,poster} from './components.js';
const routeCard = (cards, index, event=false) => {
 const [name,kind,,first,second] = cards[index];
 return `<button class="route-card" data-card="${index}"><b>${name}</b><div class="card-art">${image(kind==='coffee'?'station-pottery':kind)}</div><div class="card-meta">${event?`<span>${icon('cal')}${first}</span><span>${icon('pin')}${second}</span>`:`${pill('walk',first)}${pill('clock',second)}${pill('flag','順路','lime')}`}</div></button>`;
};
const task = (snapshot) => `<button data-action="task" class="task-band">${image('mission-friend')}<div><b>今日探索任務</b><p>在鶯歌完成 3 個節點打卡</p><div class="task-progress"><progress aria-label="今日探索任務" value="${snapshot.task.current}" max="${snapshot.task.total}"></progress><strong>${snapshot.task.current}/${snapshot.task.total}</strong></div></div></button>`;
const explore = ({category,catalog:{cats,cards,snapshot}}) => `${choices(cats,category,'category')}${category==='全部'?`${poster(false)}<div class="section-head"><h2>精選探索</h2>${button('看更多 →','more')}</div><div class="twocol">${routeCard(cards,0)}${routeCard(cards,1)}</div>${task(snapshot)}<h2 class="subhead">共遊・附近活動</h2><div class="twocol">${routeCard(cards,2,true)}${routeCard(cards,3,true)}</div>`:category==='任務'?task(snapshot):`<h2 class="subhead">${category}</h2><div class="twocol">${cards.map((item,i)=>item[2]===category?routeCard(cards,i,i===2||i===3):'').join('')}</div>`}`;

export { explore };
