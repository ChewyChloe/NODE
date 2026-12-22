// What a place card or detail sheet may say about a place. Only values present in the checked data are shown;
// anything missing stays 待確認 / 未確認 / 尚未驗證 and is never filled with a guess.

/** Short key facts for a card: hours, price and walking, each marked confirmed or pending. */
export function placeFacts(point){
    const hours=point.hours?String(point.hours).split(/[；;]/u)[0].trim():null;
    const price=point.admission?.label??(point.price===0?'免費':null);
    const walk=point.walking?.meters>0&&point.walking?.seconds>0
        ?'步行約 '+Math.ceil(point.walking.seconds/60)+' 分・'+formatMeters(point.walking.meters):null;
    return [
        {key:'hours',icon:'clock',label:'營業時間',value:hours,pending:'營業時間待確認'},
        {key:'price',icon:'bag',label:'價位',value:price,pending:'價位未確認'},
        {key:'walk',icon:'walk',label:'步行',value:walk,pending:'步行尚未驗證'}
    ].map(fact=>({...fact,confirmed:Boolean(fact.value),text:fact.value??fact.pending}));
}

export function formatMeters(meters){
    return meters>=1000?(Math.round(meters/100)/10)+' 公里':Math.round(meters)+' 公尺';
}

/** Category chip text: type・setting・district, skipping anything unknown. */
export function placeMeta(point){
    return [point.type,point.setting,point.district].filter(Boolean).join('・');
}

const SOURCE_NAMES={
    'tourism-open-data':'觀光署公開資料',
    'taipei-tourism-api':'臺北旅遊網',
    'museum-and-osm':'館方公告與 OpenStreetMap'
};
export const sourceName=kind=>SOURCE_NAMES[kind]??'公開資料';

/** One shared line for the list, naming every source the shown places come from. */
export function sourceNotice(points){
    const names=[...new Set(points.map(point=>sourceName(point.sourceKind)))];
    if(!names.length)return '';
    return names.join('、');
}

/** Category pills for one station: 全部 plus the types found there, keeping a chosen type that has no match. */
export function categoryPills(points,selected=''){
    const types=[...new Set(points.map(point=>point.type).filter(Boolean))];
    if(selected&&!types.includes(selected))types.unshift(selected);
    return [['','全部'],...types.map(type=>[type,type])];
}

/** Saving keeps an existing row as it is, so a place marked 去過 is not turned back into 想去. */
export function savePlace(favorites,place){
    return favorites.some(row=>row.place===place)?favorites:[...favorites,{id:place,place,status:'wish'}];
}

/**
 * Sentences that only say "check with the venue" are dropped: the terms page says it once for the whole app.
 * A clause that carries a fact (打卡以內壢車站為準) stays.
 */
const HEDGE=/(請以|仍以|以)[^，。；]*(公告|官方|館方|店家|主辦|現場)[^，。；]*為準|請核對[^，。；]*(館方|官方|公告)|公開資料收錄/;
export function dropHedges(text){
    return String(text??'').split(/(?<=[。；])/).map(sentence=>{
        if(!HEDGE.test(sentence))return sentence;
        // Keep the factual clauses of a mixed sentence; drop the whole sentence when nothing factual is left.
        const kept=sentence.replace(/[。；]$/,'').split('，').filter(clause=>!HEDGE.test(clause));
        return kept.length?kept.join('，')+'。':'';
    }).join('').replace(/；$/,'。').trim();
}
export function placeIntro(point){
    return dropHedges(point.summary)||null;
}
