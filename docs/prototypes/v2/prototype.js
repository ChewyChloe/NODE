import {directions,characters,screens,places} from './data.js';
import {renderApp,renderMoodboard,renderRationale,renderCharacters} from './views.js';
import {drawShare,downloadShare} from './share.js';
const app=document.querySelector('#app'),device=document.querySelector('#device'),moodboard=document.querySelector('#moodboard');
const initial={direction:'pocket',screen:'home',mode:'prototype',character:'spirit',characterChosen:false,scenario:'ready',budget:45,place:'book',zoom:1,greeted:false,quiet:false,task:false,saved:[],started:false,ended:false,collected:['book'],collectionFilter:'all',stampStory:null,shareRoute:false};
let state=structuredClone(initial);
const parseHash=()=>{const p=new URLSearchParams(location.hash.slice(1));return {direction:Object.hasOwn(directions,p.get('direction'))?p.get('direction'):'pocket',screen:screens.some(x=>x[0]===p.get('screen'))?p.get('screen'):'home',mode:['prototype','wireframe','moodboard'].includes(p.get('mode'))?p.get('mode'):'prototype',...(Object.hasOwn(characters,p.get('character'))?{character:p.get('character'),characterChosen:true}:{})};};
Object.assign(state,parseHash());if(!state.characterChosen)state.character=directions[state.direction].character;
function updateHash(push=false){const p=new URLSearchParams({direction:state.direction,screen:state.screen,mode:state.mode,character:state.character});history[push?'pushState':'replaceState']({screen:state.screen},'',`#${p}`);}
function announce(text){document.querySelector('#announcement').textContent=text;}
function render({focusHeading=false,restoreSelector=null}={}){
 app.dataset.direction=state.direction;app.classList.toggle('wireframe',state.mode==='wireframe');app.innerHTML=renderApp(state);
 if(state.mode==='wireframe')app.querySelectorAll('.story-scene,.companion-art,.stamp-art').forEach(svg=>{const box=svg.viewBox.baseVal,w=box.width||200,h=box.height||160;svg.innerHTML=`<rect x="2" y="2" width="${w-4}" height="${h-4}" fill="#EFEEE9" stroke="#716355" stroke-dasharray="5 5"/><path d="M2 2L${w-2} ${h-2}M${w-2} 2L2 ${h-2}" stroke="#A99E90"/>`;});
 document.querySelector('.skip-link')?.setAttribute('href',state.mode==='moodboard'?'#mood-heading':'#app-heading');device.hidden=state.mode==='moodboard';moodboard.hidden=state.mode!=='moodboard';if(state.mode==='moodboard')moodboard.innerHTML=renderMoodboard(state);
 document.querySelector('#rationale').innerHTML=renderRationale(state);
 document.querySelectorAll('[data-direction]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.direction===state.direction)));
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===state.mode)));
 document.querySelector('#screen-picker').value=state.screen;document.querySelector('#character-picker').value=state.character;document.querySelector('#scenario-picker').value=state.scenario;
 if(state.screen==='share'&&state.mode!=='moodboard')drawShare(document.querySelector('#share-preview'),state).catch(()=>{const status=document.querySelector('#download-status');if(status)status.textContent='圖片暫時無法排版，請重新開啟分享畫面。';});
 if(focusHeading)document.querySelector('#app-heading')?.focus({preventScroll:true});else if(restoreSelector)app.querySelector(restoreSelector)?.focus({preventScroll:true});
}
function navigate(screen){state.screen=screen;updateHash(true);render({focusHeading:true});device.scrollIntoView({block:'start',behavior:'instant'});}
function chooseDirection(id){state.direction=id;if(!state.characterChosen)state.character=directions[id].character;updateHash();render();}
document.querySelectorAll('[data-direction]').forEach(b=>b.addEventListener('click',()=>chooseDirection(b.dataset.direction)));
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{state.mode=b.dataset.mode;updateHash();render();}));
document.querySelector('#screen-picker').addEventListener('change',e=>navigate(e.target.value));
document.querySelector('#character-picker').addEventListener('change',e=>{state.character=e.target.value;state.characterChosen=true;updateHash();render();});
document.querySelector('#scenario-picker').addEventListener('change',e=>{state.scenario=e.target.value;render();announce(state.scenario==='offline'?'示意交通資料中斷，探索可行性未知。':'示意交通狀態已更新。');});
document.querySelector('#reset-study').addEventListener('click',()=>{const {direction,screen,mode,character,characterChosen}=state;state={...structuredClone(initial),direction,screen,mode,character,characterChosen};render();announce('已重設示意狀態。');});
document.querySelector('#character-studies').innerHTML=renderCharacters();document.querySelector('#character-studies').addEventListener('click',e=>{const b=e.target.closest('[data-character]');if(!b)return;state.character=b.dataset.character;state.characterChosen=true;updateHash();render();device.scrollIntoView({block:'start',behavior:'instant'});announce('已換上'+characters[state.character].name+'概念。');});
app.addEventListener('input',e=>{if(e.target.id==='time-lens'){state.budget=Number(e.target.value);render({restoreSelector:'#time-lens'});}});
app.addEventListener('change',e=>{if(e.target.id==='gentle-task'){state.task=e.target.checked;announce(state.task?'已選擇這個可隨時略過的小任務。':'已略過小任務，仍可自由探索。');}if(e.target.id==='share-route'){state.shareRoute=e.target.checked;render({restoreSelector:'#share-route'});}});
app.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]');if(!b)return;const act=b.dataset.action;const selector=`button[data-action="${act}"]`;
 if(['home','map','passport','share','journey'].includes(act)){navigate(act);return;}
 if(act==='back'){navigate(['detail','journey'].includes(state.screen)?'map':state.screen==='share'?'passport':'home');return;}
 if(act==='open-book'){state.place='book';navigate('detail');return;}
 if(act==='select-place'){state.place=b.dataset.place;navigate('detail');return;}
 if(act==='greet'){state.greeted=true;render({restoreSelector:selector});const friend=app.querySelector('.companion-tap');if(!state.quiet&&!matchMedia('(prefers-reduced-motion: reduce)').matches){friend?.classList.add('tap-greeting');friend?.addEventListener('animationend',()=>friend.classList.remove('tap-greeting'),{once:true});}return;}
 if(act==='quiet'){state.quiet=!state.quiet;render({restoreSelector:selector});announce(state.quiet?'已開啟安靜陪伴。':'已關閉安靜陪伴。');return;}
 if(act==='save-place'){state.saved=state.saved.includes(state.place)?state.saved.filter(x=>x!==state.place):[...state.saved,state.place];render({restoreSelector:selector});return;}
 if(act==='start-journey'){const p=places.find(x=>x.id===state.place);if(state.scenario==='offline'||state.budget<p.minimum)return;state.started=true;state.ended=false;navigate('journey');return;}
 if(act==='zoom-in'||act==='zoom-out'||act==='recenter'){state.zoom=act==='recenter'?1:Math.min(1.8,Math.max(1,state.zoom+(act==='zoom-in' ? 0.2 : -0.2)));render({restoreSelector:selector});return;}
 if(act==='finish-open'){document.querySelector('#finish-dialog').showModal();return;}
 if(act==='finish-cancel'){document.querySelector('#finish-dialog').close();app.querySelector('[data-action="finish-open"]').focus();return;}
 if(act==='finish-confirm'){document.querySelector('#finish-dialog').close();if(!state.collected.includes(state.place))state.collected.push(state.place);state.ended=true;state.started=false;render({focusHeading:true});announce('已加入一枚示意收藏章，不代表真實造訪。');return;}
 if(act==='stop-journey'){state.started=false;state.ended=true;render({focusHeading:true});announce('已停止這段模擬探索，沒有新增收藏。');return;}
 if(act==='filter-all'||act==='filter-collected'){state.collectionFilter=act==='filter-all'?'all':'collected';render({restoreSelector:selector});return;}
 if(act==='stamp-story'){state.stampStory=b.dataset.place;render({restoreSelector:`button[data-action="stamp-story"][data-place="${state.stampStory}"]`});return;}
 if(act==='download-share'){const status=document.querySelector('#download-status');try{await downloadShare(document.querySelector('#share-preview'),state.direction);if(status?.isConnected)status.textContent='已下載示意圖片。分享前仍可以回來調整。';}catch(error){if(status?.isConnected)status.textContent=error.message;}return;}
});
window.addEventListener('popstate',()=>{Object.assign(state,parseHash());render({focusHeading:true});});
window.addEventListener('pagehide',()=>{app.querySelector('.tap-greeting')?.classList.remove('tap-greeting');});
updateHash();render();
