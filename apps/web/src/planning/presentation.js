import {image} from '../art.js';

export function planAsset(parent, name, className = 'plan-art') {
    const wrapper = document.createElement('span');
    wrapper.className = className;
    wrapper.innerHTML = image('plan-' + name);
    parent.append(wrapper);
    return wrapper;
}

export function planHeading(parent, title, {art = 'settings', back} = {}) {
    const hero = document.createElement('section');
    hero.className = 'plan-hero';
    parent.append(hero);
    const settings = document.createElement('button');
    settings.type = 'button';
    settings.className = 'dark plan-back';
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden','true');
    arrow.textContent = '‹';
    // One back control everywhere: it names the action, not the current page.
    settings.append(arrow, document.createTextNode('返回'));
    settings.addEventListener('click', back);
    settings.setAttribute('aria-label', art === 'settings' ? '返回今天' : '返回行程設定');
    hero.append(settings);
    const heading = document.createElement('h2');
    heading.textContent = title;
    hero.append(heading);
    planAsset(hero, art+'-art', 'plan-hero-art');
}

export function planTimeline(parent, legs, {modeNames,time,label}) {
    const timeline = document.createElement('ol');
    timeline.className = 'plan-timeline';
    parent.append(timeline);
    for (const [index,leg] of legs.entries()) {
        const entry = document.createElement('li');
        entry.className = 'plan-step';
        entry.dataset.mode = leg.mode;
        timeline.append(entry);
        const details = document.createElement('div');
        details.className = 'plan-step-card';
        entry.append(details);
        const summary = document.createElement('div');
        summary.className = 'plan-step-head';
        details.append(summary);
        const glyph = leg.mode === 'wait' ? 'rail' : leg.mode==='bike'?'walk':leg.mode;
        planAsset(summary,'icon-'+glyph,'plan-step-icon');
        const body = document.createElement('span');
        body.className = 'plan-step-copy';
        summary.append(body);
        const range = document.createElement('span');
        range.className = 'plan-step-time';
        range.textContent = `${time(leg.depart)}–${time(leg.arrive)}`;
        const heading = document.createElement('strong');
        heading.textContent = (leg.provider==='TDX THSR v2'?'高鐵':modeNames[leg.mode])+(leg.providerId?' '+leg.providerId+(leg.mode==='rail'?' 次':' 路'):'');
        const line = document.createElement('span');
        line.className = 'plan-step-line';
        line.textContent = leg.mode === 'visit'
            ? `${label(leg.from)}（約 ${Math.round((leg.arrive-leg.depart)/60000)} 分鐘）`
            : `${leg.fromLabel??label(leg.from)} → ${leg.toLabel??label(leg.to)}`;
        body.append(range,heading,line);
        if (leg.mode==='visit') planAsset(summary,'leg-visit-art','plan-step-visit-art');
        const caption = document.createElement('p');
        caption.className = 'plan-step-meta';
        caption.textContent = `第 ${index+1} 段 · ${Math.round((leg.arrive-leg.depart)/60000)} 分鐘${leg.status==='delayed'?' · 已按延誤更新':''}`;
        details.append(caption);
        if(leg.conditional){const note=document.createElement('p');note.textContent='租借及還車空位為查核時狀態，抵達前請重新確認。';details.append(note);}
        if(['SCHEDULED','ESTIMATED'].includes(leg.evidenceStatus)){
            const source=document.createElement('p');
            source.textContent='來源：'+leg.provider+(leg.evidenceStatus==='ESTIMATED'?'・班表及站間行駛時間推估':'・官方計畫時刻');
            details.append(source);
        }
    }
}
