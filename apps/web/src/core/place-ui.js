// Shared place pieces used by 附近探索, the map sheet, 我的收藏 and recommendations:
// PlaceThumbnail, BookmarkButton, VerificationBadge, PlaceCard and PlaceDetailSheet.
// The snackbar itself lives in the session toast (ctx.undoable shows 復原); raiseSnackbar keeps it above open sheets.
import {node,action,sheetHandle} from '../local/ui.js';
import {icon} from '../icons.js';
import {canUseArtwork} from './location-assets.js';
import {nodeApi} from './api.js';
import {recordLookup} from './data-gaps.js';
import {unsave} from '../local/favorites-data.js';
import {placeFacts,placeIntro,placeMeta,savePlace,sourceName,SOURCE_DISCLAIMER} from './place-facts.js';
import {hubOf} from './hubs.js';

const PATHS={
    back:'M15 5l-7 7 7 7',share:'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',city:'M3 21h18M5 21V11h5v10M10 21V5h7v16M17 21v-7h3v7M13 9h1M13 13h1',lock:'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',chat:'M4 5h16v11H9l-5 4z',photo:'M4 5h16v14H4zM4 15l5-5 5 5 3-3 3 3M15 9h.01',filter:'M4 5h16l-6 8v6l-4-2v-4z',move:'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',trash:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',rotate:'M20 12a8 8 0 1 1-3-6.2M20 4v5h-5',plus:'M12 5v14M5 12h14',sliders:'M4 7h10M18 7h2M4 17h4M12 17h8M16 4v6M10 14v6',
    grid:'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',list:'M4 6h16M4 12h16M4 18h16',
    bookmark:'M6 3h12v18l-6-4-6 4z',more:'M12 5h.01M12 12h.01M12 19h.01',folder:'M3 6h6l2 2h10v11H3z',
    steps:'M8 3c-2 0-3 3-3 6s1 4 3 4 3-2 3-5-1-5-3-5zM6 15h4v2a2 2 0 0 1-4 0zM16 7c2 0 3 3 3 6s-1 4-3 4-3-2-3-5 1-5 3-5zM14 19h4v.5a2 2 0 0 1-4 0z',
    check:'M5 12l5 5 9-10',minus:'M5 12h14',train:'M7 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 10h16M8 14h.01M16 14h.01M8 21l2-4M16 21l-2-4',
    clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',flag:'M5 21V4M5 4h11l-2 4 2 4H5',
    pencil:'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',refresh:'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',cal:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',walk:'M13 4a1.5 1.5 0 1 0 0 .01M10 21l2-6 3 3v3M9 11l3-3 3 3 3 1M12 8l-1 5',
    camera:'M4 7h4l2-3h4l2 3h4v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',users:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 1 0 0-6M22 21c0-3-2-5-4-5.5',
    play:'M7 4l13 8-13 8z',external:'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',book:'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7',vase:'M9 3h6M10 3v3c-3 1.5-5 4-5 7.5A6.5 6.5 0 0 0 12 21a6.5 6.5 0 0 0 7-7.5C19 10 17 7.5 14 6V3',
    food:'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10',map:'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',heart:'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    star:'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',event:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',window:'M5 4h14v12H5zM3 20h18M9 16v4M15 16v4M5 10h14',search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',info:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5v.01',locate:'M12 2v3M12 19v3M2 12h3M19 12h3M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',close:'M6 6l12 12M18 6 6 18',chevron:'m9 5 7 7-7 7',pin:'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'
};
export const glyph=(name,filled=false)=>`<svg viewBox="0 0 24 24" aria-hidden="true"${filled?' class="is-filled"':''}><path d="${PATHS[name]}"/></svg>`;
export function iconButton(parent,name,label,fn,cls){
    const button=action(parent,'',fn,cls);
    button.innerHTML=glyph(name);button.setAttribute('aria-label',label);
    return button;
}

// Approved scene illustrations by place type. They are illustrations, never shown as photos of the place.
const SCENE_BY_TYPE=[
    [['地方工藝'],'pottery_workshop_v1'],
    [['展覽','博物館','美術館','文化市場'],'historic_street_v2'],
    [['古蹟','文化資產','地方文化','街區','書店街'],'historic_street_v1'],
    [['鐵道文化','車站'],'station_exterior_v2'],
    [['公園','公共空間','校園','圖書館'],'urban_park_v2'],
    [['步道','散步'],'mountain_trail_v1'],
    [['咖啡廳','甜品','特色餐飲'],'cafe_exterior_v2'],
    [['市集','地方商家'],'local_market_v1']
];
const SCENE_BY_PLACE={ceramics:'pottery_workshop_v1','yingge-walk':'urban_park_v2'};
let sceneManifest=null;
export function loadScenes(){
    sceneManifest??=fetch(new URL('assets/scenes/manifest.json',document.baseURI)).then(r=>r.ok?r.json():{assets:[]}).catch(()=>({assets:[]}));
    return sceneManifest;
}
export function artworkResolver(manifest){
    const approved=new Map((manifest?.assets??[]).filter(asset=>canUseArtwork(asset)).map(asset=>[asset.id,asset]));
    return row=>{
        if(row.art)return {src:row.art,name:row.name,kind:'illustration'};
        const id=SCENE_BY_PLACE[row.id]??SCENE_BY_TYPE.find(([types])=>types.includes(row.type))?.[1]??'urban_street_v1';
        const asset=approved.get(id)??approved.get('urban_street_v1');
        return asset?{src:'assets/scenes/'+asset.src,name:asset.name,kind:'illustration'}:null;
    };
}

/** Picture for a place. AI scene art always carries a visible 情境插畫 tag so it is never read as a photo. */
// Background colours for place pictures, from the retro palette; each picture keeps the same colour everywhere.
export const PLACE_TONES=['#FDADBB','#EFD3AB','#BBD6B0','#FFCCCC','#A3BFB8','#E5DA77','#E9A58D','#C9A3D4','#ECDED0','#A6C2A2','#E2AD60','#C4C290'];
export function placeTone(key=''){
    const print=String(key).match(/prints\/(\d+)-/);
    if(print)return PLACE_TONES[(Number(print[1])-1)%PLACE_TONES.length];
    let hash=0;for(const char of String(key))hash=(hash*31+char.codePointAt(0))>>>0;
    return PLACE_TONES[hash%PLACE_TONES.length];
}
export function PlaceThumbnail(host,art,{cls=''}={}){
    const figure=node('span',null,host,('place-thumb '+cls).trim());
    if(!art){figure.classList.add('is-empty');figure.innerHTML=glyph('pin');return figure;}
    figure.style.setProperty('--tone',placeTone(art.src));
    const img=node('img',null,figure);img.src=art.src;img.alt='';img.loading='lazy';img.decoding='async';
    return figure;
}

export const isSaved=(data,id)=>data.favorites.some(row=>row.place===id);

/** Outline when not saved, filled when saved. Both directions go through ctx.undoable, so the snackbar offers 復原. */
export function BookmarkButton(host,ctx,place,{before,cls=''}={}){
    const saved=isSaved(ctx.data,place.id);
    const button=action(host,'',()=>{
        before?.();
        const run=ctx.undoable??ctx.remove;
        run(d=>{if(saved)unsave(d,place.id);else d.favorites=savePlace(d.favorites,place.id);},saved?'已取消收藏':'已加入收藏');
    },('place-bookmark '+cls).trim());
    button.innerHTML=glyph('bookmark',saved);
    button.setAttribute('aria-pressed',String(saved));
    button.setAttribute('aria-label',(saved?'取消收藏 ':'收藏 ')+place.name);
    return button;
}

/** A fact row: confirmed values in ink, unverified ones at low weight with their 待確認 wording. */
export function VerificationBadge(host,fact,tag='li'){
    const row=node(tag,null,host,'place-fact'+(fact.confirmed?'':' is-pending'));
    row.insertAdjacentHTML('afterbegin',icon(fact.icon));
    node('span',fact.text,row);
    if(fact.confirmed)row.setAttribute('aria-label',fact.label+'：'+fact.text);
    return row;
}

/** Horizontal card: picture, name, bookmark, category chip, up to three key facts and 查看詳情. */
export function PlaceCard(host,ctx,point,{art,open,before}){
    const card=node('article',null,host,'place-card');
    card.dataset.place=point.id;
    PlaceThumbnail(card,art);
    const body=node('div',null,card,'place-card-body');
    const head=node('div',null,body,'place-card-head');
    node('h3',point.name,head,'place-card-name');
    BookmarkButton(head,ctx,point,{before});
    const meta=placeMeta(point);
    if(meta)node('p',meta,body,'place-chip');
    const facts=node('ul',null,body,'place-facts');
    // On a card, unconfirmed hours and price share one quiet line instead of two grey rows.
    const shown=placeFacts(point),pending=shown.filter(fact=>!fact.confirmed&&fact.key!=='walk');
    for(const fact of shown){
        if(pending.length>1&&fact===pending[0])VerificationBadge(facts,{...fact,text:pending.map(item=>item.label).join('、')+'待確認'});
        else if(pending.length<2||!pending.includes(fact))VerificationBadge(facts,fact);
    }
    const more=action(body,'',open,'place-card-more');
    more.innerHTML='<span>查看詳情</span>'+glyph('chevron');
    more.setAttribute('aria-label','查看「'+point.name+'」詳情');
    // The picture and name open the same detail; only the button is in the tab order.
    card.addEventListener('click',event=>{if(!event.target.closest('button,a'))open();});
    return card;
}

/** Price from the place API; Google is credited only when Google sent the value. */
export function restaurantPrice(host,id){
    const value=node('span','讀取中',host);
    nodeApi('/api/places/price?id='+encodeURIComponent(id),{signal:AbortSignal.timeout(6000)})
        .then(response=>response.ok?response.json():null).catch(()=>null).then(body=>{
            if(!value.isConnected)return;
            value.replaceChildren();
            if(!body?.available||!body.found||(body.level===null&&!body.range)){value.textContent='價位未確認';value.closest('.place-detail-fact')?.classList.add('is-pending');return;}
            if(body.level!==null)node('span',body.level===0?'免費':'$'.repeat(body.level),value,'price-level');
            if(body.range)node('span',' 每人 NT$'+body.range.from+(body.range.to?'–'+body.range.to:'+'),value);
            const credit=node('a','資料來自 Google 地圖',value,'node-text');
            credit.href=body.maps??'https://maps.google.com/';credit.target='_blank';credit.rel='noopener noreferrer';
        });
}

/** Keeps the snackbar on top when a modal sheet opens after it. */
export function raiseSnackbar(){
    const toast=document.getElementById('node-toast');
    if(!toast||toast.hidden)return;
    // Outside an open modal everything is inert, so the snackbar moves into the sheet to keep 復原 tappable.
    const sheet=[...document.querySelectorAll('dialog[open]')].at(-1);
    if(sheet&&toast.parentElement!==sheet){
        if(toast.popover&&toast.matches(':popover-open'))toast.hidePopover();
        sheet.append(toast);
    }
    if(toast.popover){if(toast.matches(':popover-open'))toast.hidePopover();toast.showPopover();}
}

function factBlock(host,iconName,label,lines,pending){
    const block=node('div',null,host,'place-detail-fact'+(pending?' is-pending':''));
    block.insertAdjacentHTML('afterbegin',icon(iconName));
    const text=node('div',null,block);
    node('dt',label,text);
    const value=node('dd',null,text);
    for(const line of lines)node('span',line,value);
    return value;
}

/**
 * Bottom sheet with everything about one place. It reopens after a redraw while ctx.ui.placeSheet names the place.
 * `sections(body)` adds page-specific parts (stay planning, links) between the facts and the source.
 */
export function PlaceDetailSheet(parent,ctx,point,{art,sections,before,warnings=[]}={}){
    const dialog=node('dialog',null,parent,'corridor-sheet place-sheet');
    dialog.id='place-sheet-'+point.id.replace(/[^a-z0-9_-]/gi,'');
    sheetHandle(dialog);
    const head=node('div',null,dialog,'corridor-sheet-head place-sheet-head');
    action(head,'關閉',()=>dialog.close(),'node-text').autofocus=true;
    const body=node('div',null,dialog,'place-sheet-body');
    if(art){
        const hero=PlaceThumbnail(body,art,{cls:'place-sheet-art'});
        hero.dataset.station=point.station??'';
    }
    // Closures and conflicts come before anything else in the sheet.
    for(const warning of warnings)node('p',warning,body,'core-warning');
    const tags=node('div',null,body,'place-sheet-tags');
    [point.district,point.type,point.setting].filter(Boolean).forEach((text,index)=>node('span',text,tags,index?'':'is-area'));
    const title=node('h2',point.name,body,'place-sheet-title');title.id=dialog.id+'-title';
    dialog.setAttribute('aria-labelledby',title.id);
    const facts=node('dl',null,body,'place-detail-facts');
    // Known facts get their own row; everything still unconfirmed shares one quiet row instead of a grey row each.
    const pending=[];
    const hours=point.hours?String(point.hours).split(/[；，](?=假日 |每月|辦事處|假日與)/u):null;
    if(hours)factBlock(facts,'clock','營業時間',hours);else pending.push('營業時間');
    if(point.id.startsWith('tour-restaurant_'))restaurantPrice(factBlock(facts,'bag','門票與價位',[]),point.id);
    else{
        const lines=point.admission?[point.admission.label,...(point.admission.note?[point.admission.note]:[]),'官網核對 '+point.admission.checked]
            :point.price===0?['免費']:null;
        if(lines)factBlock(facts,'bag','門票與價位',lines);else pending.push('價位');
    }
    const walk=point.walking;
    if(walk)factBlock(facts,'walk','步行距離與時間',[walk.meters+' 公尺・約 '+Math.ceil(walk.seconds/60)+' 分','路線核對 '+walk.checkedOn]);
    else pending.push('步行距離');
    if(pending.length)factBlock(facts,'clock','尚待查證',[pending.join('、')+'還沒有官方資料，出發前請先向場館確認'],true);
    const intro=placeIntro(point);
    if(intro)node('p',intro,body,'place-sheet-intro');
    if(point.approach)node('p',point.approach,body,'node-note');
    sections?.(body,dialog);

    const source=node('section',null,body,'place-sheet-source');
    node('h4','資料來源',source);
    node('p',sourceName(point.sourceKind)+(point.checkedOn?'・最後查核 '+point.checkedOn:'')+(point.sourceUpdated?'・來源更新 '+point.sourceUpdated.slice(0,10):''),source);
    if(point.summary===SOURCE_DISCLAIMER)node('p',SOURCE_DISCLAIMER,source,'node-note');
    if(point.license)node('p',point.license,source,'node-note');
    if(point.source){
        const link=node('a','查看原始資料 ↗',source,'node-text');
        link.href=point.source;link.target='_blank';link.rel='noopener noreferrer';
    }

    // Bottom dock: save, and check in at this place's station.
    const dock=node('div',null,dialog,'place-sheet-dock');
    BookmarkButton(dock,ctx,point,{before,cls:'place-dock-save'});
    if(point.station){
        const go=action(dock,'',()=>{before?.();ctx.ui.placeSheet=null;ctx.ui.checkStation=point.station;ctx.ui.checkMode='place';ctx.ui.checkPlace=point.id;ctx.ui.checkMessage=null;ctx.ui.autoVerify=Boolean(ctx.data.profile.geo);dialog.close();ctx.go('local-checkin');},'place-dock-checkin');
        go.innerHTML='<span>我到了，打卡</span><span class="dot-arrow">'+icon('arrow')+'</span>';
    }
    dialog.addEventListener('close',()=>{if(ctx.ui.placeSheet===point.id)ctx.ui.placeSheet=null;});
    dialog.addEventListener('click',event=>{
        const box=dialog.getBoundingClientRect();
        if(event.target===dialog&&event.clientY<box.top)dialog.close();
    });
    const open=()=>{
        ctx.ui.placeSheet=point.id;
        if(!dialog.open){dialog.showModal();dialog.scrollTop=0;if(!ctx.ui.demoWorkspace)recordLookup(point.id);}
        raiseSnackbar();
    };
    if(ctx.ui.placeSheet===point.id)queueMicrotask(()=>{if(dialog.isConnected&&!dialog.open){dialog.showModal();raiseSnackbar();}});
    return {dialog,open,body};
}

/** Page top bar shared by the rebuilt pages: back, title and an optional round button on the right. */
/**
 * Secondary page head, as in the approved mockups: the brand header stays, then a small 返回,
 * a large title with an optional action, a one-line lead and an optional illustration.
 * Passport pages (fallback 'passport') put 返回 and the title into the brand header row instead.
 */
/** The row of switches under an area or a second-level title. Switching replaces the address, so 返回 leaves the whole screen. */
function hubStrip(host,hub,current){
    const strip=node('div',null,host,'hub-strip');
    strip.setAttribute('role','navigation');
    strip.setAttribute('aria-label',(hub.title??hub.tabs[0][1])+'的分頁');
    for(const [route,label] of hub.tabs){
        const tab=action(strip,label,()=>{if(route!==current||location.hash.slice(1)!==route)location.replace('#'+route);},'hub-tab');
        if(route===current){tab.setAttribute('aria-current','page');queueMicrotask(()=>revealInRow(strip,tab));}
    }
    return strip;
}
/** Bring the chosen chip into view sideways only; scrollIntoView would also drag the whole page down to it. */
export function revealInRow(row,chip){
    if(!row||!chip?.getBoundingClientRect)return;
    const left=chip.getBoundingClientRect().left-row.getBoundingClientRect().left;
    if(left<0||left+chip.offsetWidth>row.clientWidth)row.scrollLeft+=left-(row.clientWidth-chip.offsetWidth)/2;
}
/** Every page top sits in one fixed place, right under the brand bar, so no page can push it around. */
function topSlot(parent){
    const slot=parent.closest?.('#app')?.querySelector(':scope > .page-top-slot');
    if(!slot)return parent;
    slot.replaceChildren();
    return slot;
}
/** The strip alone, for the four area pages that keep the brand bar. */
export function areaStrip(host,route){
    const at=hubOf(route);
    if(!at?.hub.main||at.step)return null;
    const top=node('header',null,topSlot(host),'place-top page-head is-area');
    hubStrip(node('div',null,top,'hub-row'),at.hub,at.tab);
    return top;
}
/**
 * One page top everywhere.
 * Area tabs: the row of switches. Second-level screens: 返回, the screen's name, its switches.
 * A step under a switch keeps the same top and goes back to that switch.
 */
export function pageTop(parent,ctx,title,{fallback='explore',action:right,lead,art,inside=false,route=location.hash.slice(1)}={}){
    const at=hubOf(route),hub=at?.hub;
    const areaTab=Boolean(hub?.main&&!at.step);
    const plain=!hub||Boolean(hub.main&&at.step);
    const top=node('header',null,inside?parent:topSlot(parent),'place-top page-head'+(areaTab?' is-area':'')+(art?' has-art':''));
    let button=null,row;
    if(areaTab){
        row=node('div',null,top,'hub-row');
        node('h2',title,top,'visually-hidden');
    }else{
        const target=at?.step?at.tab:hub?hub.owner:fallback;
        const back=action(top,'',()=>{if(window.history.state?.nodeFrom)window.history.back();else ctx.go(target);},'page-back');
        back.innerHTML=glyph('back')+'<span>返回</span>';
        row=node('div',null,top,'page-title-row');
        node('h2',plain?title:hub.title,row);
    }
    if(right&&!areaTab)button=iconButton(row,right.icon,right.label,right.run,'place-round');
    if(hub&&!plain&&hub.tabs.length>1)hubStrip(areaTab?row:top,hub,at.tab);
    if(right&&areaTab)button=iconButton(row,right.icon,right.label,right.run,'place-round');
    if(lead)node('p',lead,top,'page-lead');
    if(art){const img=node('img',null,top,'page-art');img.src='assets/'+art+'.png';img.alt='';}
    return {top,button,row};
}

/**
 * Generic bottom sheet. It reopens after a redraw while ctx.ui.pageSheet holds its key,
 * so a save inside the sheet does not throw the user back to the page.
 */
export function Sheet(parent,ctx,{key,title,done='關閉'}){
    const dialog=node('dialog',null,parent,'corridor-sheet place-sheet');
    dialog.id='sheet-'+String(key).replace(/[^a-z0-9_-]/gi,'');
    sheetHandle(dialog);
    const head=node('div',null,dialog,'corridor-sheet-head place-sheet-head is-plain');
    const heading=node('h3',title,head);heading.id=dialog.id+'-title';
    dialog.setAttribute('aria-labelledby',heading.id);
    action(head,done,()=>dialog.close(),'node-text').autofocus=true;
    const body=node('div',null,dialog,'place-sheet-body');
    dialog.addEventListener('close',()=>{if(ctx.ui.pageSheet===key)ctx.ui.pageSheet=null;});
    dialog.addEventListener('click',event=>{
        const box=dialog.getBoundingClientRect();
        if(event.target===dialog&&event.clientY<box.top)dialog.close();
    });
    const open=()=>{ctx.ui.pageSheet=key;if(!dialog.open){dialog.showModal();dialog.scrollTop=0;}raiseSnackbar();};
    if(ctx.ui.pageSheet===key)queueMicrotask(()=>{if(dialog.isConnected&&!dialog.open){dialog.showModal();raiseSnackbar();}});
    return {dialog,head,body,open,heading};
}

/** A tappable row that opens something: title, optional subtitle and a chevron. */
export function linkRow(parent,title,sub,run,cls=''){
    const button=action(parent,'',run??(()=>{}),('node-row place-row '+cls).trim());
    const text=node('span',null,button,'node-row-text');
    node('span',title,text,'node-row-title');
    if(sub)node('span',sub,text,'node-row-sub');
    // Not open yet: say so in words, so a grey row is never the only hint.
    if(!run){button.disabled=true;button.classList.add('is-readonly');node('span','尚未開放',button,'row-soon');return button;}
    button.insertAdjacentHTML('beforeend',glyph('chevron'));
    return button;
}

/** Horizontal pills; `items` are [value,label]. */
export function pills(parent,label,items,value,onPick){
    const row=node('div',null,parent,'place-pills');
    row.setAttribute('role','group');row.setAttribute('aria-label',label);
    for(const [id,text] of items){
        const pill=action(row,text,()=>onPick(id),'place-pill');
        pill.setAttribute('aria-pressed',String(value===id));
    }
    queueMicrotask(()=>revealInRow(row,row.querySelector('[aria-pressed=true]')));
    return row;
}

/** Empty state with a real next step: an icon, what is missing, why, and one or more actions. */

/**
 * Vertical route timeline. Each step: {time, title, sub, kind}. A missing time shows 待確認, never a guess.
 */
export function RouteTimeline(parent,steps,{label='路線時間軸'}={}){
    const list=node('ol',null,parent,'route-line');list.setAttribute('aria-label',label);
    for(const step of steps){
        const item=node('li',null,list,'route-step is-'+(step.kind??'stop'));
        node('span',step.time??'待確認',item,'route-time'+(step.time?'':' is-pending'));
        node('span',null,item,'route-dot');
        const body=node('span',null,item,'route-body');
        node('strong',step.title,body);
        if(step.sub)node('small',step.sub,body);
    }
    return list;
}

/** Two or more small status tiles: icon, label, value. A value of null reads 待確認. */
export function StatusTiles(parent,tiles){
    const row=node('div',null,parent,'status-tiles');
    for(const tile of tiles){
        const box=node('div',null,row,'status-tile'+(tile.value?'':' is-pending')+(tile.tone?' is-'+tile.tone:''));
        const mark=node('span',null,box,'status-tile-icon');mark.innerHTML=glyph(tile.icon);
        const text=node('span',null,box);
        node('small',tile.label,text);
        const value=node('strong',tile.value??'待確認',text);
        if(tile.live)value.setAttribute('aria-live','polite');
        tile.ref?.(value,box);
    }
    return row;
}
