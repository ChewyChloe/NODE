// 我的收藏: saved places as picture rows, status tabs, sort and type filter, and personal lists.
// Saved data stays in the existing workspace (favorites, lists); every change goes through ctx.change.
import {node,action,sheetHandle} from './ui.js';
import {places,stations} from './domain.js';
import {loadPlaceData} from '../core/local-places.js';
import {glyph,iconButton,pageTop,loadScenes,artworkResolver,PlaceThumbnail,BookmarkButton} from '../core/place-ui.js';
import {STATUS_LABELS,SORTS,LIST_SUGGESTIONS,favoriteRows,statusCounts,visibleRows,typesOf,setStatus,unsave,deleteList,listName,toggleListItem,listCover} from './favorites-data.js';
import {newId} from './domain.js';
import {loadActivities} from '../repository.js';
import {dateSpan} from '../core/activity-radar.js';

const svg=glyph;

/** A bottom sheet that is reopened after a redraw when ctx.ui.favoriteSheet names it. */
function sheet(parent,ctx,key,title){
    const dialog=node('dialog',null,parent,'corridor-sheet node-sheet fav-sheet');
    sheetHandle(dialog);
    const head=node('div',null,dialog,'corridor-sheet-head');
    const heading=node('h3',title,head);heading.id='fav-sheet-'+key.replace(/[^a-z0-9-]/gi,'');
    dialog.setAttribute('aria-labelledby',heading.id);
    action(head,'完成',()=>dialog.close(),'node-text');
    const body=node('div',null,dialog,'node-sheet-body');
    dialog.addEventListener('close',()=>{if(ctx.ui.favoriteSheet===key)ctx.ui.favoriteSheet=null;});
    dialog.addEventListener('click',event=>{
        const box=dialog.getBoundingClientRect();
        if(event.target===dialog&&event.clientY<box.top)dialog.close();
    });
    const open=()=>{ctx.ui.favoriteSheet=key;if(!dialog.open)dialog.showModal();};
    if(ctx.ui.favoriteSheet===key)setTimeout(()=>{if(dialog.isConnected&&!dialog.open)dialog.showModal();});
    return {dialog,body,open,heading};
}

let current=null;
globalThis.addEventListener?.('hashchange',()=>{if(current)current.ui.favoriteSheet=null;});
export function favorites(parent,ctx){
    current=ctx;
    const host=node('section',null,parent,'fav');
    Promise.all([loadPlaceData().catch(()=>({places:[],rail:[],bus:[]})),loadScenes()]).then(([data,manifest])=>{
        const catalog=data.places;
        const stops=new Map([...data.rail,...data.bus].map(row=>[row.id,row.name]));
        if(!host.isConnected)return;
        const known=[...places,...catalog.filter(row=>!places.some(place=>place.id===row.id))];
        render(host,ctx,known,artworkResolver(manifest),stops);
    });
    drawTop(host,ctx);
}

function drawTop(host,ctx){
    const {top,button:add}=pageTop(host,ctx,'我的收藏',{action:{icon:'plus',label:'建立新清單',run:()=>host.querySelector('.fav-new-list')?.click()}});
    return top;
}

function render(host,ctx,catalog,artworkFor,stops){
    const ui=ctx.ui.favoritesView??={status:'all',type:'',sort:'recent',layout:'cards'};
    const rows=favoriteRows(ctx.data.favorites,catalog);
    const counts=statusCounts(rows);
    // Stations and activities are saved from their own cards; they belong in the same list of saved things.
    const others=ctx.data.stationBookmarks.length+ctx.data.activityFavorites.length;
    counts.all+=others;
    if(ui.type&&!rows.some(row=>row.type===ui.type))ui.type='';
    const saveStatus=(place,status,message)=>ctx.change(d=>{d.favorites=setStatus(d.favorites,place,status);},message);
    const goDetail=row=>{
        if(!row.station)return;
        ctx.ui.favoriteSheet=null;
        ctx.ui.placeStation=row.station;ctx.ui.focusPlace=row.id;ctx.go('core-local-places');
    };

    // Status tabs with live counts, plus sort and type filter behind one button.
    const bar=node('div',null,host,'fav-bar');
    const tabs=node('div',null,bar,'fav-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','收藏狀態');
    for(const [id,label] of [['all','全部'],['wish','想去'],['visited','去過']]){
        const tab=action(tabs,'',()=>{ui.status=id;ctx.redraw();},'fav-tab');
        node('span',label,tab);node('b',String(counts[id]),tab);
        tab.setAttribute('aria-pressed',String(ui.status===id));
        tab.setAttribute('aria-label',label+' '+counts[id]+' 筆');
    }
    const options=sheet(host,ctx,'options','排序與篩選');
    const optionsButton=iconButton(bar,'sliders','排序與篩選',options.open,'fav-round');
    if(ui.type||ui.sort!=='recent'){optionsButton.classList.add('is-active');optionsButton.setAttribute('aria-label','排序與篩選（已套用）');}
    node('h4','排序',options.body);
    const sorts=node('div',null,options.body,'fav-chips');
    for(const [id,label] of SORTS){
        const chip=action(sorts,label,()=>{ui.sort=id;ctx.redraw();},'fav-chip');chip.setAttribute('aria-pressed',String(ui.sort===id));
    }
    node('h4','地點類型',options.body);
    const types=node('div',null,options.body,'fav-chips');
    for(const [id,label] of [['','全部類型'],...typesOf(rows).map(type=>[type,type])]){
        const chip=action(types,label,()=>{ui.type=id;ctx.redraw();},'fav-chip');chip.setAttribute('aria-pressed',String(ui.type===id));
    }
    if(ui.type||ui.sort!=='recent')action(options.body,'恢復預設',()=>{ui.type='';ui.sort='recent';ctx.redraw();},'node-text');

    // Saved places.
    const head=node('div',null,host,'fav-head');
    node('h3','收藏地點',head);
    const layout=node('div',null,head,'fav-layout');layout.setAttribute('role','group');layout.setAttribute('aria-label','檢視方式');
    for(const [id,name,label] of [['cards','grid','卡片檢視'],['list','list','清單檢視']]){
        const button=iconButton(layout,name,label,()=>{ui.layout=id;ctx.redraw();},'fav-layout-button');
        button.setAttribute('aria-pressed',String(ui.layout===id));
    }
    const shown=visibleRows(rows,ui,stations.map(row=>row.id));
    const list=node('ul',null,host,'fav-items is-'+ui.layout);
    if(!rows.length&&others&&ui.status==='all'){head.hidden=true;list.hidden=true;}
    else if(!rows.length)empty(host,'還沒有收藏的地方','',()=>openBrowse(),'找地方收藏');
    else if(!shown.length)empty(host,ui.status==='visited'?'還沒有標記去過的地方':ui.status==='wish'?'還沒有想去的地方':'沒有符合條件的地方',
        '',()=>{ui.status='all';ui.type='';ctx.redraw();},'顯示全部');
    for(const row of shown){
        const item=node('li',null,list,'fav-item');
        const main=action(item,'',()=>goDetail(row),'fav-main');
        main.disabled=!row.station;
        main.setAttribute('aria-label',row.name+'，'+row.type+'，'+STATUS_LABELS[row.status]+(row.station?'，查看地點詳情':''));
        const art=artworkFor(row);
        if(ui.layout==='cards'&&art)PlaceThumbnail(main,art,{cls:'fav-thumb'});
        const copy=node('span',null,main,'fav-copy');
        node('strong',row.name,copy,'fav-name');
        node('span',row.type,copy,'fav-type');
        node('span',STATUS_LABELS[row.status],copy,'fav-status is-'+row.status);
        const tools=node('div',null,item,'fav-tools');
        BookmarkButton(tools,ctx,{id:row.id,name:row.name},{before:()=>{ctx.ui.favoriteSheet=null;},cls:'fav-icon fav-bookmark'});
        const menu=sheet(host,ctx,'item-'+row.id,row.name);
        iconButton(tools,'more','更多操作：'+row.name,menu.open,'fav-icon');
        itemMenu(menu.body,ctx,row,saveStatus,goDetail);
    }

    if(ui.status==='all'&&!ui.type)savedOthers(host,ctx,stops);

    // Personal lists: covers come from saved places inside them; deleting a list keeps the favorites.
    node('h3','我的清單',host,'fav-section');
    const savedIds=new Set(ctx.data.favorites.map(row=>row.place));
    const lists=node('ul',null,host,'fav-lists');
    for(const saved of ctx.data.lists){
        const li=node('li',null,lists);
        const editor=sheet(host,ctx,'list-'+saved.id,saved.name);
        const card=action(li,'',editor.open,'fav-list-card');
        const cover=listCover(saved,savedIds,id=>artworkFor(rows.find(row=>row.id===id)??{id,type:''}));
        const coverBox=node('span',null,card,'fav-list-cover');
        if(cover){const img=node('img',null,coverBox);img.src=cover.src;img.alt='';img.loading='lazy';}
        else coverBox.innerHTML=svg('folder');
        const text=node('span',null,card,'fav-copy');
        node('strong',saved.name,text,'fav-name');
        const count=saved.items.filter(id=>savedIds.has(id)).length;
        node('span',count?count+' 個地方':'還沒有地方',text,'fav-type');
        card.setAttribute('aria-label',saved.name+'，'+(count?count+' 個地方':'還沒有地方')+'，編輯清單');
        listEditor(editor,ctx,saved,rows);
    }
    const creator=sheet(host,ctx,'new-list','建立收藏清單');
    const create=action(node('li',null,lists),'',creator.open,'fav-create fav-new-list');
    create.innerHTML=svg('folder')+'<span class="fav-copy"><strong class="fav-name">建立收藏清單</strong></span>';
    nameForm(creator.body,ctx,'',ctx.data.lists,null,name=>{
        ctx.ui.favoriteSheet=null;creator.dialog.close();
        ctx.change(d=>{d.lists.push({id:newId(),name,items:[]});},'已建立清單「'+name+'」');
    });
    const suggest=node('div',null,creator.body,'fav-chips');
    for(const name of LIST_SUGGESTIONS.filter(name=>!ctx.data.lists.some(list=>list.name===name)))
        action(suggest,name,()=>{const input=creator.body.querySelector('input');input.value=name;input.focus();},'fav-chip');

    // Browse and save more places.
    const browse=sheet(host,ctx,'browse','找更多地方收藏');
    const browseRow=action(host,'',browse.open,'node-row fav-browse-row');
    const unsaved=catalog.filter(place=>!savedIds.has(place.id));
    browseRow.innerHTML='<span class="node-row-text"><span class="node-row-title">找更多地方收藏</span><span class="node-row-sub">'+unsaved.length+' 個地方</span></span>';
    browseRow.insertAdjacentHTML('beforeend',`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>`);
    function openBrowse(){browse.open();}
    const search=node('input',null,browse.body,'node-search');
    Object.assign(search,{type:'search',placeholder:'搜尋地名或類型',value:ctx.ui.favoriteSearch??''});search.setAttribute('aria-label','搜尋地方');
    const results=node('div',null,browse.body,'favorites-browse');
    const draw=()=>{
        ctx.ui.favoriteSearch=search.value;
        const q=search.value.trim();
        const match=unsaved.filter(place=>!q||place.name.includes(q)||String(place.type).includes(q));
        results.replaceChildren();
        for(const place of match.slice(0,40)){
            const row=node('div',null,results,'favorites-browse-row');
            const text=node('span',null,row);node('strong',place.name,text);node('small',place.type??'地方',text);
            action(row,'收藏',()=>saveStatus(place.id,'wish','已收藏「'+place.name+'」'),'fav-chip');
        }
        if(!match.length)node('p','沒有符合的地方',results,'node-note');
        else if(match.length>40)node('p','還有 '+(match.length-40)+' 個，輸入關鍵字縮小範圍',results,'node-note');
    };
    search.addEventListener('input',draw);draw();
}

/** Saved stations and activities: one row each, opening where it was saved from, with the same bookmark to take it out. */
function savedOthers(host,ctx,stops){
    const row=(list,icon,name,note,open,remove)=>{
        const item=node('li',null,list,'fav-other');
        const main=action(item,'',open,'fav-other-main');
        main.innerHTML='<span class="row-icon">'+svg(icon)+'</span>';
        const copy=node('span',null,main,'fav-copy');
        node('strong',name,copy,'fav-name');
        const small=node('span',note,copy,'fav-type');small.hidden=!note;
        const off=action(item,'',remove,'place-bookmark');off.innerHTML=svg('bookmark',true);
        off.setAttribute('aria-pressed','true');off.setAttribute('aria-label','取消收藏 '+name);
        return {title:copy.firstChild,small,main,off};
    };
    if(ctx.data.stationBookmarks.length){
        node('h3','站點',host,'fav-section');
        const list=node('ul',null,host,'fav-others');
        for(const id of ctx.data.stationBookmarks)row(list,'train',stops.get(id)??id,'',()=>{ctx.ui.placeStation=id;ctx.go('map');},
            ()=>ctx.undoable(d=>{d.stationBookmarks=d.stationBookmarks.filter(item=>item!==id);},'已取消收藏'));
    }
    if(ctx.data.activityFavorites.length){
        node('h3','活動',host,'fav-section');
        const list=node('ul',null,host,'fav-others');
        const rows=ctx.data.activityFavorites.map(id=>[id,row(list,'cal','讀取活動中…','',()=>{ctx.ui.activityId=id;ctx.go('local-activities');},
            ()=>ctx.undoable(d=>{d.activityFavorites=d.activityFavorites.filter(item=>item!==id);},'已取消收藏活動'))]);
        const fill=items=>{
            for(const [id,view] of rows){
                const item=items?.find(entry=>entry.id===id);
                view.title.textContent=item?.title??(items?'已結束或下架的活動':'活動資料暫時讀不到');
                if(item){view.small.textContent=dateSpan(item.start,item.end||item.start)+(item.venue?'・'+item.venue:'');view.small.hidden=false;view.off.setAttribute('aria-label','取消收藏 '+item.title);}
                else view.main.disabled=true;
            }
        };
        loadActivities().then(feed=>{if(list.isConnected)fill(feed.items);}).catch(()=>{if(list.isConnected)fill(null);});
    }
}

function empty(host,title,text,run,label){
    const box=node('div',null,host,'fav-empty');
    node('strong',title,box);if(text)node('p',text,box);
    action(box,label,run,'fav-chip');
}

function itemMenu(body,ctx,row,saveStatus,goDetail){
    node('h4','收藏狀態',body);
    const status=node('div',null,body,'fav-chips');
    for(const [id,label] of [['wish','想去'],['visited','去過']]){
        const chip=action(status,label,()=>{if(row.status!==id)saveStatus(row.id,id,'已改為「'+label+'」');},'fav-chip');
        chip.setAttribute('aria-pressed',String(row.status===id));
    }
    node('p','「去過」不算打卡，沒有地方章',body,'node-note');
    node('h4','加入清單',body);
    const lists=node('div',null,body,'fav-chips');
    if(!ctx.data.lists.length)node('p','還沒有清單',lists,'node-note');
    for(const list of ctx.data.lists){
        const inList=list.items.includes(row.id);
        const chip=action(lists,list.name,()=>ctx.change(d=>{
            const target=d.lists.find(item=>item.id===list.id);target.items=toggleListItem(target,row.id);
        },(inList?'已從「':'已加入「')+list.name+'」'),'fav-chip');
        chip.setAttribute('aria-pressed',String(inList));
    }
    const actions=node('div',null,body,'fav-menu-actions');
    const detail=action(actions,'查看地點詳情',()=>goDetail(row),'fav-menu-item');
    if(!row.station){detail.disabled=true;detail.textContent='這個地方沒有詳情頁';}
    action(actions,'取消收藏',()=>{ctx.ui.favoriteSheet=null;ctx.remove(d=>unsave(d,row.id),'已取消收藏「'+row.name+'」');},'fav-menu-item is-danger');
}

function nameForm(body,ctx,value,lists,exceptId,save){
    const form=node('form',null,body,'fav-name-form');
    const label=node('label','清單名稱',form,'node-field');
    const input=node('input',null,label);Object.assign(input,{name:'name',maxLength:60,value,required:true,autocomplete:'off'});
    const error=node('p',null,form,'node-error');error.setAttribute('role','alert');
    const submit=node('button',exceptId?'儲存名稱':'建立清單',form,'fav-primary');submit.type='submit';
    form.addEventListener('submit',event=>{
        event.preventDefault();error.textContent='';
        try{save(listName(input.value,lists,exceptId));}catch(failure){error.textContent=failure.message;}
    });
    return form;
}

function listEditor(editor,ctx,list,rows){
    nameForm(editor.body,ctx,list.name,ctx.data.lists,list.id,name=>{
        if(name!==list.name)ctx.change(d=>{d.lists.find(item=>item.id===list.id).name=name;},'清單已改名為「'+name+'」');
    });
    node('h4','清單裡的地方',editor.body);
    const items=node('div',null,editor.body,'fav-chips');
    if(!rows.length)node('p','還沒有收藏的地方',items,'node-note');
    for(const row of rows){
        const inList=list.items.includes(row.id);
        const chip=action(items,row.name,()=>ctx.change(d=>{
            const target=d.lists.find(item=>item.id===list.id);target.items=toggleListItem(target,row.id);
        },(inList?'已從清單移除「':'已加入「')+row.name+'」'),'fav-chip');
        chip.setAttribute('aria-pressed',String(inList));
    }
    node('p','刪除清單不會取消收藏',editor.body,'node-note');
    action(editor.body,'刪除這個清單',()=>{editor.dialog.close();ctx.ui.favoriteSheet=null;ctx.remove(d=>deleteList(d,list.id),'已刪除清單「'+list.name+'」');},'fav-menu-item is-danger');
}
