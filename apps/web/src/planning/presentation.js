import {icon} from '../icons.js';
import {image} from '../art.js';
import {pageTop} from '../core/place-ui.js';

export function planAsset(parent, name, className = 'plan-art') {
    const wrapper = document.createElement('span');
    wrapper.className = className;
    wrapper.innerHTML = image('plan-' + name);
    parent.append(wrapper);
    return wrapper;
}

export function planHeading(parent, title, {go} = {}) {
    // The same top as every other screen: 返回, the screen's name, its row of switches.
    pageTop(parent,{go},title);
}

/** Hours and minutes as a short figure: 174 → 2 小時 54 分. */
export function span(totalMinutes) {
    const h = Math.floor(totalMinutes / 60), m = totalMinutes % 60;
    return (h ? h + ' 小時' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' 分' : '');
}

/** One row per leg: clock time, an icon on the line, where to, and how long. Words only where a figure cannot say it. */
export function planTimeline(parent, legs, {modeNames,time,label}) {
    const timeline = document.createElement('ol');
    timeline.className = 'trip-legs';
    parent.append(timeline);
    const add = (tag, text, host, cls) => { const el = document.createElement(tag); if (text) el.textContent = text; if (cls) el.className = cls; host.append(el); return el; };
    for (const leg of legs) {
        const row = add('li', null, timeline, 'trip-leg');
        row.dataset.mode = leg.mode;
        add('span', time(leg.depart), row, 'trip-leg-time');
        const dot = add('span', null, row, 'trip-leg-dot');
        dot.setAttribute('aria-hidden','true');
        dot.innerHTML = icon({rail:'train',bus:'bus',bike:'bike',walk:'walk',wait:'clock',visit:'pin'}[leg.mode] ?? 'pin');
        const main = add('span', null, row, 'trip-leg-main');
        const mode = (leg.provider==='TDX THSR v2'?'高鐵':modeNames[leg.mode])+(leg.providerId?' '+leg.providerId+(leg.mode==='rail'?' 次':' 路'):'');
        add('strong', leg.mode==='wait' ? '候車' : leg.mode==='visit' ? label(leg.from) : (leg.toLabel??label(leg.to)), main);
        const tags = [];
        if (!['wait','visit','walk'].includes(leg.mode)) tags.push(mode);
        if (leg.mode==='walk') tags.push('步行');
        if (leg.evidenceStatus==='ESTIMATED') tags.push('推估');
        if (leg.evidenceStatus==='SCHEDULED') tags.push('表定');
        if (leg.status==='delayed') tags.push('已按延誤更新');
        if (leg.conditional) tags.push('車位到站前再確認');
        if (tags.length) add('small', tags.join('・'), main);
        add('span', span(Math.round((leg.arrive-leg.depart)/60000)), row, 'trip-leg-dur');
    }
    const last = legs.at(-1);
    if (last) {
        const end = add('li', null, timeline, 'trip-leg is-end');
        add('span', time(last.arrive), end, 'trip-leg-time');
        add('span', null, end, 'trip-leg-dot').innerHTML = icon('flag');
        add('strong', '抵達', add('span', null, end, 'trip-leg-main'));
    }
}
