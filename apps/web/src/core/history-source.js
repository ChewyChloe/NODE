export function historicalPair(sources,placeId){
    const rows=sources.filter(row=>row.placeId===placeId&&row.photo&&row.checkedOn&&
        row.placeConfidence==='confirmed'&&row.dateConfidence==='confirmed').sort((a,b)=>a.date.localeCompare(b.date));
    const today=rows.filter(row=>row.kind==='today').at(-1);
    const history=today&&rows.find(row=>row.kind==='historical'&&row.date<today.date);
    return history?[history,today]:null;
}

export function localMemoryPreview(entry){
    if(!entry?.memory?.confirmed||entry.memory.status!=='pending'||!entry.place)return null;
    return {place:entry.place,date:entry.date,text:entry.text,tips:entry.memory.tips,minutes:entry.memory.minutes,
        conditions:entry.memory.conditions,reason:entry.memory.reason,photo:entry.memory.sharePhoto?entry.photo:''};
}
