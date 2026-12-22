import {action} from '../local/ui.js';
import {icon} from '../icons.js';

/** How far the knob has gone, 0 to 1, and whether letting go there counts. */
export const slideProgress=(moved,room)=>room>0?Math.min(1,Math.max(0,moved/room)):0;
export const SLIDE_DONE=.85;

/**
 * Slide from left to right to confirm. Also a real button: Enter, Space and assistive clicks run it at once,
 * and for a finger that cannot drag, a first tap shows how and a second tap runs it.
 * If `run` leaves the button disabled (still working), the knob waits at the end until `button.reset()`.
 */
export function SlideButton(parent,label,run,cls=''){
    const button=action(parent,'',null,('slide-button '+cls).trim());
    button.setAttribute('aria-label',label);
    button.innerHTML='<span class="slide-label" aria-hidden="true"></span><span class="slide-fill" aria-hidden="true"></span><span class="slide-knob" aria-hidden="true">'+icon('arrow')+'</span>';
    const text=button.querySelector('.slide-label'),knob=button.querySelector('.slide-knob');
    text.textContent=label;
    let start=null,progress=0,dragged=false,done=false,hint=0;
    const paint=value=>{progress=value;button.style.setProperty('--slide',String(value));};
    const room=()=>button.clientWidth-knob.offsetWidth-12;
    const finish=()=>{
        if(done)return;
        done=true;clearTimeout(hint);text.textContent=label;
        button.classList.remove('is-dragging','is-hinting');button.classList.add('is-done');paint(1);
        // Long enough to see the knob land, then on to the check-in.
        setTimeout(()=>{run();if(!button.disabled)button.reset();},220);
    };
    button.reset=()=>{button.disabled=false;done=false;button.classList.remove('is-done');paint(0);};
    button.addEventListener('pointerdown',event=>{
        if(done||button.disabled||!event.isPrimary||event.button!==0)return;
        start=event.clientX;dragged=false;button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointermove',event=>{
        if(start===null)return;
        const moved=event.clientX-start;
        if(!dragged&&moved<6)return;
        dragged=true;button.classList.add('is-dragging');button.classList.remove('is-hinting');
        paint(slideProgress(moved,room()));
    });
    const release=event=>{
        if(start===null)return;
        start=null;button.classList.remove('is-dragging');
        if(event.type==='pointerup'&&progress>=SLIDE_DONE)finish();else paint(0);
    };
    button.addEventListener('pointerup',release);
    button.addEventListener('pointercancel',release);
    button.addEventListener('click',event=>{
        // The click that ends a drag is not a tap.
        if(dragged){dragged=false;return;}
        if(event.detail===0||button.classList.contains('is-hinting')){finish();return;}
        button.classList.add('is-hinting');text.textContent='往右滑，或再點一下';
        clearTimeout(hint);
        hint=setTimeout(()=>{button.classList.remove('is-hinting');text.textContent=label;},3000);
    });
    paint(0);
    return button;
}
