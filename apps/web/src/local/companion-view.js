import {resolveCompanion,roleNames} from './companion.js';

export function paintCompanion(host,role,mood,{source=asset=>asset.src,animate=false}={}) {
    const asset=resolveCompanion(role,mood.state);
    if(!asset)return;
    host.dataset.mood=mood.state;
    host.dataset.role=asset.role;
    host.dataset.pose=asset.pose;
    host.dataset.assetStatus=asset.status;
    const image=host.querySelector('[data-companion-image]');
    const next=source(asset);
    if(image.getAttribute('src')!==next)image.src=next;
    const button=host.querySelector('[data-companion-tap]');
    button?.setAttribute('aria-label',roleNames[asset.role]+'・打招呼');
    const name=host.querySelector('[data-companion-name]');
    if(name)name.textContent=roleNames[asset.role];
    const speech=host.querySelector('[data-companion-copy]');
    if(speech&&speech.textContent!==mood.copy)speech.textContent=mood.copy;
    image.removeAttribute('data-motion');
    if(animate&&asset.motion&&!document.hidden){
        void image.offsetWidth;
        image.dataset.motion=asset.motion;
    }
}
