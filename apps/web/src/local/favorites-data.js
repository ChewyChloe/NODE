// Favorites page data: counts, filtering, sorting and list covers, all computed from the stored workspace.
// Nothing here writes; the page applies changes through ctx.change so IndexedDB stays the only store.

export const STATUS_LABELS={wish:'想去',visited:'去過'};
export const SORTS=[['recent','最近收藏'],['name','名稱'],['station','依車站']];
export const LIST_SUGGESTIONS=['下次想去','通勤途中','週末散步','口袋咖啡廳'];

/** Joins saved rows with place details; a place missing from the catalog keeps its id as the name. */
export function favoriteRows(favorites,catalog){
    const byId=new Map(catalog.map(place=>[place.id,place]));
    return favorites.map((item,index)=>{
        const place=byId.get(item.place);
        return {id:item.place,status:item.status,order:index,name:place?.name??item.place,
            type:place?.type??'地方',station:place?.station??null,known:Boolean(place)};
    });
}

export function statusCounts(rows){
    return {all:rows.length,wish:rows.filter(row=>row.status==='wish').length,visited:rows.filter(row=>row.status==='visited').length};
}

const collator=new Intl.Collator('zh-Hant-TW');
/** Applies the status tab, type filter and sort order; the input is never reordered in place. */
export function visibleRows(rows,{status='all',type='',sort='recent'}={},stationOrder=[]){
    const list=rows.filter(row=>(status==='all'||row.status===status)&&(!type||row.type===type));
    const stationIndex=id=>{const at=stationOrder.indexOf(id);return at<0?Infinity:at;};
    if(sort==='name')return list.sort((a,b)=>collator.compare(a.name,b.name));
    if(sort==='station')return list.sort((a,b)=>stationIndex(a.station)-stationIndex(b.station)||collator.compare(a.name,b.name));
    return list.sort((a,b)=>b.order-a.order);
}

export const typesOf=rows=>[...new Set(rows.map(row=>row.type))].sort(collator.compare);

/** Changes a status without moving the row, so 最近收藏 order is kept. */
export function setStatus(favorites,place,status){
    if(!STATUS_LABELS[status])throw new Error('未知的收藏狀態');
    return favorites.some(row=>row.place===place)
        ?favorites.map(row=>row.place===place?{...row,status}:row)
        :[...favorites,{id:place,place,status}];
}

/** Removing a favorite also takes it out of every list; lists themselves stay. */
export function unsave(data,place){
    data.favorites=data.favorites.filter(row=>row.place!==place);
    for(const list of data.lists)list.items=list.items.filter(id=>id!==place);
}

/** Deleting a list never touches the saved places. */
export function deleteList(data,listId){
    data.lists=data.lists.filter(list=>list.id!==listId);
}

export function listName(value,lists,exceptId=null){
    const name=String(value??'').trim();
    if(!name)throw new Error('請輸入清單名稱');
    if(name.length>60)throw new Error('清單名稱最多 60 字');
    if(lists.some(list=>list.id!==exceptId&&list.name===name))throw new Error('已有同名清單');
    return name;
}

export function toggleListItem(list,place){
    return list.items.includes(place)?list.items.filter(id=>id!==place):[...list.items,place];
}

/** The cover is the first item in the list that is still saved and has artwork. */
export function listCover(list,savedIds,artworkFor){
    for(const id of list.items){
        if(!savedIds.has(id))continue;
        const art=artworkFor(id);
        if(art)return art;
    }
    return null;
}
