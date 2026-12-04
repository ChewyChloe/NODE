export const cityObjectIds=['ceramics','ceramics-workshop','park-garden','book-house','railway'];

export function verifiedVisits(data){
    return data.visits.filter(row=>row.origin==='device'&&row.kind==='visit')
        .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
}

export function cityEvidence(data,catalog={}){
    const visits=verifiedVisits(data);
    const places=new Map((catalog.places??[]).map(place=>[place.id,place]));
    const rail=new Set((catalog.rail??[]).map(station=>station.id));
    const railVisits=[];
    for(const visit of visits){
        if(rail.has(visit.station)&&!railVisits.some(row=>row.station===visit.station))railVisits.push(visit);
    }
    const matches=predicate=>visits.find(row=>{
        const place=places.get(row.place);
        return place?.trust==='verified-static'&&place.station===row.station&&predicate(place);
    });
    return {
        ceramics:visits.find(row=>row.station==='yingge'&&!row.place),
        'ceramics-workshop':matches(place=>place.id==='ceramics'),
        'park-garden':matches(place=>place.type==='公園'),
        'book-house':matches(place=>place.type==='書店'||place.type==='圖書館'),
        railway:railVisits[1]
    };
}

export function placeCityObject(data,catalog,id,slot,scene='0'){
    if(!cityObjectIds.includes(id)||!cityEvidence(data,catalog)[id])throw new Error('尚未取得此物件的探索證據');
    if(!['0','1','2'].includes(scene)||!(slot===null||Number.isInteger(slot)&&slot>=0&&slot<((data.profile.cityExpanded??[]).includes(scene)?16:9)))throw new Error('無效的小城市位置');
    const layout={...data.profile.cityLayout?.[scene]};
    if(slot===null)delete layout[id];
    else{
        if(Object.entries(layout).some(([key,value])=>key!==id&&value===slot))throw new Error('這個位置已有收藏物件');
        layout[id]=slot;
    }
    data.profile.cityLayout={...data.profile.cityLayout,[scene]:layout};
}

export function growthTasks(data,catalog,day){
    const visits=verifiedVisits(data);
    const getDay=value=>Date.parse(value+'T00:00:00Z');
    const now=getDay(day);
    const weekStart=now-((new Date(now).getUTCDay()+6)%7)*86400000;
    const places=new Map(catalog.places.map(place=>[place.id,place]));
    const type=(visit,types)=>types.includes(places.get(visit.place)?.type);
    const today=visits.filter(row=>row.date===day);
    const week=visits.filter(row=>getDay(row.date)>=weekStart&&row.date<=day);
    return [
        ['daily-spot','今日地方探索','每日',today.some(row=>places.has(row.place))],
        ['weekly-station','本週解鎖一站','每週',week.some(row=>!visits.some(prior=>prior.station===row.station&&getDay(prior.date)<weekStart))],
        ['culture','鶯歌陶藝探索','地方限定',visits.some(row=>row.place==='ceramics')],
        ['arts','書香與藝文','長期',visits.some(row=>type(row,['書店','圖書館','美術館','展覽']))],
        ['nature','走進公園','長期',visits.some(row=>type(row,['公園','步道']))],
        ['architecture','閱讀地方建築','長期',visits.some(row=>type(row,['古蹟','歷史建築','文化資產']))],
        ['picture-book','寫一頁旅程繪本','長期',data.entries.some(row=>row.journeyId&&(row.text||row.photo))]
    ].map(([id,title,period,complete])=>({id,title,period,complete}));
}
