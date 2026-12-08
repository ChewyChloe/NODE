// Data adapter for story templates. Every number comes from the local workspace;
// absent evidence stays null so the template leaves it blank.
import {localDay} from '../local/domain.js';

const verifiedVisit=row=>row.origin==='device'&&row.kind==='visit';

export function periodPrefix(period,today=localDay()){
    if(period==='month')return today.slice(0,7);
    if(period==='year')return today.slice(0,4);
    return '';
}
const dayOf=text=>new Date(Date.parse(text+'T00:00:00Z'));
const isoDay=date=>date.toISOString().slice(0,10);
/** Monday-to-Sunday week (Asia/Taipei calendar days) that contains `today`. */
export function weekRange(today=localDay()){
    const date=dayOf(today);
    const offset=(date.getUTCDay()+6)%7;
    const start=new Date(date.getTime()-offset*86400000);
    return [isoDay(start),isoDay(new Date(start.getTime()+6*86400000))];
}
/** Predicate on a record's YYYY-MM-DD date for the chosen period. */
export function periodFilter(period,today=localDay()){
    if(period==='week'){
        const [from,to]=weekRange(today);
        return date=>typeof date==='string'&&date>=from&&date<=to;
    }
    const prefix=periodPrefix(period,today);
    return date=>typeof date==='string'&&date.startsWith(prefix);
}
export function periodLabel(period,today=localDay()){
    if(period==='week'){
        const [from,to]=weekRange(today).map(day=>Number(day.slice(5,7))+'/'+Number(day.slice(8)));
        return from+'–'+to+'・節點 NODE';
    }
    if(period==='month')return Number(today.slice(0,4))+' 年 '+Number(today.slice(5,7))+' 月・節點 NODE';
    if(period==='year')return Number(today.slice(0,4))+' 年・節點 NODE';
    return '我的探索紀錄・節點 NODE';
}

/** Numbers for the metric layers. */
export function storySummary(data,period='month',today=localDay()){
    const within=periodFilter(period,today);
    const inPeriod=row=>within(row.date);
    const visits=data.visits.filter(row=>verifiedVisit(row)&&inPeriod(row));
    const minutes=data.entries.filter(row=>inPeriod(row)&&Number.isInteger(row.memory?.minutes)).map(row=>row.memory.minutes);
    return {
        stations:new Set(visits.map(row=>row.station)).size,
        // Only stays the person confirmed in the picture book count. No estimate is drawn.
        stayMinutes:minutes.length?minutes.reduce((sum,value)=>sum+value,0):null,
        // Favorites carry no date, so this is always the current total.
        savedPlaces:new Set(data.favorites.map(row=>row.place)).size,
        periodLabel:periodLabel(period,today)
    };
}

export const explorationStyles=[
    {id:'route',title:'順路探險家',tags:['#順路下車','#小巷散步','#地方故事'],description:'不是每天出遠門，\n日常也能有新發現。',
        rule:'旅程中的定位打卡',unit:'次'},
    {id:'culture',title:'文化收藏家',tags:['#看展覽','#老街故事','#慢慢看'],description:'把城市的故事，\n一件件收進口袋。',
        rule:'展覽與文化紀錄',unit:'筆'},
    {id:'walker',title:'散步觀察家',tags:['#小巷散步','#街角發現','#慢步調'],description:'走慢一點，\n街角就會打招呼。',
        rule:'散步與街區紀錄',unit:'筆'},
    {id:'photo',title:'光影記錄者',tags:['#隨手拍','#日常風景','#私人繪本'],description:'每張照片，\n都是路上的書籤。',
        rule:'含照片的繪本頁',unit:'頁'},
    {id:'wish',title:'地方心願家',tags:['#收藏清單','#下次去','#慢慢解鎖'],description:'清單先存好，\n路過就能出發。',
        rule:'想去的收藏地點',unit:'處'},
    {id:'starter',title:'探索新手',tags:['#第一站','#慢慢來','#日常冒險'],description:'第一站，\n就從熟悉的路開始。',
        rule:'紀錄還不多',unit:''}
];
const MINIMUM=2;

/** Rule-based style: the category with the most evidence wins; ties follow list order. */
export function explorationStyle(data,period='month',today=localDay()){
    const within=periodFilter(period,today);
    const inPeriod=row=>within(row.date);
    const visits=data.visits.filter(row=>row.origin!=='demo'&&inPeriod(row));
    const linked=new Set(data.journeys.filter(row=>row.status==='completed').flatMap(row=>row.visitIds));
    const scores={
        route:visits.filter(row=>verifiedVisit(row)&&linked.has(row.id)).length,
        culture:visits.filter(row=>row.kind==='exhibition').length+
            data.explorationNotes.filter(row=>inPeriod(row)&&row.level==='culture').length+
            data.entries.filter(row=>inPeriod(row)&&row.type==='展覽').length,
        walker:visits.filter(row=>row.kind==='walk'||row.kind==='district').length,
        photo:data.entries.filter(row=>inPeriod(row)&&row.photo).length,
        wish:data.favorites.filter(row=>row.status==='wish').length
    };
    let best=null;
    for(const style of explorationStyles){
        if(!(style.id in scores))continue;
        if(scores[style.id]>=MINIMUM&&(!best||scores[style.id]>scores[best.id]))best=style;
    }
    const chosen=best??explorationStyles.at(-1);
    return {...chosen,score:scores[chosen.id]??0,scores,
        reason:best?'依據：'+chosen.rule+' '+scores[chosen.id]+' '+chosen.unit:'依據：各類紀錄都少於 '+MINIMUM+' 筆'};
}

/** Shown before the first verified station. It is a preview only: export stays off. */
export const notStarted={id:'none',title:'探索未知的勇者',tags:['#勇者出發','#第一站待解鎖','#節點NODE'],
    description:'嘩啦啦，\n準備探索新世界嗎！',rule:'尚未有定位確認的站點',unit:''};

export function storyValues(data,{period='month',styleId=null,today=localDay()}={}){
    const summary=storySummary(data,period,today);
    const automatic=explorationStyle(data,period,today);
    // Any style, the starter included, needs at least one verified station in the period.
    const ready=summary.stations>=1;
    if(!ready)return {style:{...notStarted,reason:'這段期間還沒有定位確認的站點，完成第一站打卡後才能產生限動'},summary,automatic,ready};
    const picked=styleId&&explorationStyles.find(row=>row.id===styleId);
    const style=picked?{...picked,reason:'你選擇的風格（自動判定：'+automatic.title+'）'}:automatic;
    return {style,summary,automatic,ready};
}
