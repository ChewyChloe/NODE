import {roleNames,assetStates,assetStatus,moods,transition,resolveCompanion} from '../../apps/web/src/local/companion.js';
import {paintCompanion} from '../../apps/web/src/local/companion-view.js';

const el=id=>document.getElementById(id);
const role=el('role'),pose=el('pose'),preview=el('preview'),details=el('details');
const photo=preview.querySelector('img');
const replacements=['green_explorer','yellow_star_companion'];
for(const [id,label] of Object.entries(roleNames))role.add(new Option(label,id));
for(const state of assetStates)pose.add(new Option(state,state));

for(const state of Object.keys(moods))el('event').add(new Option(state,state));

let mood='idle';
function describe(requested,actual,status){
    const id=role.value;
    const replacement=actual==='exploring'&&replacements.includes(id);
    el('source').href='originals/'+id+(replacement?'_exploring':'')+'.png';
    const source=el('source').getAttribute('href');
    const loader=new Image();
    const label=requested+' → '+actual+' · '+status+' · PNG 320 × 320 · '+source;
    details.textContent=label;
    loader.onload=()=>{if(details.textContent===label)details.textContent+=' · 原始 '+loader.naturalWidth+' × '+loader.naturalHeight;};
    loader.src=source;
}
function raw(){
    photo.removeAttribute('data-motion');
    photo.src='sprites/'+role.value+'/'+pose.value+'.png';
    photo.alt=roleNames[role.value]+' '+pose.value;
    describe(pose.value,pose.value,assetStatus(role.value,pose.value));
}
role.addEventListener('change',()=>{mood='idle';raw();});
pose.addEventListener('change',raw);
el('bg').addEventListener('change',event=>preview.dataset.bg=event.target.value);
el('size').addEventListener('change',event=>{photo.width=Number(event.target.value);photo.height=photo.width;});
el('reduce').addEventListener('change',()=>photo.removeAttribute('data-motion'));
function simulate(state){
    mood=transition(mood,state);
    const asset=resolveCompanion(role.value,mood);
    paintCompanion(preview,role.value,{state:mood,copy:moods[mood]},{source:asset=>'sprites/'+asset.role+'/'+asset.pose+'.png',animate:!el('reduce').checked});
    photo.alt=roleNames[role.value]+' '+asset.pose;
    describe(asset.requested,asset.pose,asset.status);
}
document.querySelectorAll('[data-event]').forEach(button=>button.addEventListener('click',()=>simulate(button.dataset.event)));
el('run').addEventListener('click',()=>simulate(el('event').value));
raw();
