import {collection,earnedBadges} from '../local/domain.js';

// Trial thresholds, separate from the artwork manifest.
export const badgeRules=Object.freeze({
    A05:{kind:'task',task:'exhibition',target:1,label:'完成一次既有展覽任務'},
    A08:{kind:'place',place:'ceramics',target:1,label:'在陶博館留下有效定位造訪'},
    A09:{kind:'photo',target:1,label:'建立一筆含照片的城市日誌'},
    A11:{kind:'route',route:'yingge-walk',target:1,label:'記錄一次鶯歌散步路線'},
    A12:{kind:'unique',target:3,hidden:true,label:'探索三個不同站點'},
    B02:{kind:'unique',target:2,label:'探索兩個不同站點'},
    B03:{kind:'all',label:'完成陶博館造訪和照片日誌',conditions:[
        {kind:'place',place:'ceramics',target:1},{kind:'photo',place:'ceramics',target:1}
    ]},
    B08:{kind:'photo',target:3,label:'建立三筆含照片的城市日誌'},
    B09:{kind:'visits',target:5,label:'累積五筆不同日期或站點的有效造訪'},
    B11:{kind:'task',target:2,label:'完成兩種既有探索任務'},
    C02:{kind:'first',target:1,label:'記錄首次有效探索'},
    C04:{kind:'place',place:'ceramics',target:1,label:'在陶博館留下有效定位造訪'},
    C07:{kind:'photo',target:2,label:'建立兩筆含照片的城市日誌'},
    C12:{kind:'visits',station:'taipei',target:1,period:{start:'2026-11-01',end:'2027-01-31'},
        label:'在試驗指定期間造訪臺北車站'}
});

// Inventory-only entries never reach the claim path until thresholds are reviewed.
export function badgeInventory(assets){
    return assets.map(asset=>({id:asset.id,name:asset.name,config:badgeRules[asset.id]??null,
        status:Object.hasOwn(badgeRules,asset.id)?'TRIAL_RULE':'PENDING_APPROVAL'}));
}

function evidenceFor(data){
    return {
        visits:data.visits.filter(row=>['device','manual'].includes(row.origin)),
        photos:data.entries.filter(row=>row.photo)
    };
}
function scoped(row,rule){
    return (!rule.station||rule.station===row.station)&&(!rule.place||rule.place===row.place);
}
function measure(rule,evidence){
    if(rule.kind==='all'){
        const conditions=rule.conditions.map(item=>measure(item,evidence));
        return {count:conditions.filter(item=>item.count>=item.target).length,target:conditions.length};
    }
    const relevant=evidence.visits.filter(item=>scoped(item,rule));
    const verified=relevant.filter(item=>item.origin==='device'&&item.kind==='visit');
    const counts={
        first:()=>verified.length?1:0,
        visits:()=>new Set(verified.map(item=>item.station+'|'+item.date)).size,
        unique:()=>collection(verified).size,
        place:()=>new Set(verified.map(item=>item.place+'|'+item.date)).size,
        route:()=>new Set(relevant.filter(item=>item.kind==='walk'&&item.place===rule.route).map(item=>item.date)).size,
        task:()=>new Set(earnedBadges(relevant).filter(item=>!rule.task||item.id===rule.task).map(item=>item.id)).size,
        photo:()=>new Set(evidence.photos.filter(item=>scoped(item,rule)).map(item=>item.id)).size
    };
    return {count:Math.min(rule.target,counts[rule.kind]()),target:rule.target};
}
export function badgeProgress(data,id,today){
    const rule=Object.hasOwn(badgeRules,id)?badgeRules[id]:null;
    if(!rule)return {status:'UNCONFIGURED'};
    const source=evidenceFor(data);
    const within=row=>row.date<=today&&(!rule.period||(row.date>=rule.period.start&&row.date<=rule.period.end));
    const evidence={visits:source.visits.filter(within),photos:source.photos.filter(within)};
    const progress=measure(rule,evidence);
    const ready=progress.count>=progress.target;
    const claimed=data.badgeClaims?.find(item=>item.id===id);
    const status=claimed?'ACQUIRED':ready?'UNCLAIMED':rule.hidden?'HIDDEN':rule.period?'LIMITED':progress.count?'IN_PROGRESS':'LOCKED';
    const dates=ready?[...new Set([...evidence.visits,...evidence.photos].map(row=>row.date))].sort():[];
    const earnedOn=dates.find(date=>{
        const partial={visits:evidence.visits.filter(row=>row.date<=date),photos:evidence.photos.filter(row=>row.date<=date)};
        const result=measure(rule,partial);
        return result.count>=result.target;
    });
    return {...progress,status,rule,earnedOn:claimed?.earnedOn??earnedOn,claimedOn:claimed?.date,
        relevant:evidence.visits.filter(row=>scoped(row,rule))};
}
export function claimBadge(draft,id,today){
    const result=badgeProgress(draft,id,today);
    if(result.status!=='UNCLAIMED')return false;
    (draft.badgeClaims??=[]).push({id,date:today,earnedOn:result.earnedOn});
    return true;
}
