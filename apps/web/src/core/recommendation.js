const distinct=rows=>[...new Set(rows)];
export const preferenceOptions={
    category:['陶藝','歷史','展覽','散步','街區','餐飲','自然'],
    food:['任何','素食','咖啡','地方小吃'],transport:['不限','rail','bus','walk'],
    setting:['不限','室內','戶外'],crowd:['不限','人少','可短等']
};
export function rankExploration(result,{now=Date.now(),demo=false,preferences={},session={},visits=[],favorites=[],taskIds=[],feedback=[],recent=[],blockedPlaces=[],weather=null,allowScheduled=false,learnedTags={},random}={}){
    if(result?.status!=='feasible'||(result.source==='fixture'?!demo:!['live',...(allowScheduled?['scheduled']:[])].includes(result.source)||
        !Number.isFinite(result.asOf)||result.asOf>now||!Number.isFinite(result.validUntil)||result.validUntil<=now)){
        return {ranked:[],excluded:[],reason:result?.reason??'目前沒有有效的可行交通方案'};
    }
    const ranked=[],excluded=[];
    const mode=session.novelty??preferences.novelty??50;
    const visitedStations=new Set(visits.filter(v=>v.origin==='device'&&v.kind==='visit').map(v=>v.station));
    const visitedPlaces=new Set(visits.filter(v=>v.origin==='device'&&v.kind==='visit'&&v.place).map(v=>v.place));
    const cap=session.budget??preferences.budget;
    const walkCap=session.walkMeters??preferences.walkMeters;
    for(const candidate of result.recommendations){
        const reason=[];
        const id=candidate.id;
        if(blockedPlaces.includes(id))reason.push('本機公告有異動或衝突，暫停推薦');
        if(!candidate.legs?.length||!Number.isFinite(result.arriveBy)||candidate.arrival>result.arriveBy||
            candidate.leave>candidate.leaveBy||!Number.isFinite(candidate.arrival)||!(candidate.visitSeconds>0)||
            (result.source==='live'&&candidate.legs[0].depart+60000<=now))reason.push('班次、離開時間或期限已失效');
        if(weather?.rain==='rain'&&weather.station===candidate.station&&weather.validUntil>now&&candidate.setting==='戶外')
            reason.push('該站降雨，改看室內選擇');
        const canConsiderHours=candidate.openState==='confirmed'||allowScheduled&&result.source==='scheduled'&&candidate.openState==='scheduled';
        if(candidate.safety==='blocked'||!canConsiderHours||candidate.risk==='elevated')reason.push('營業或交通安全條件未通過');
        if(candidate.charity&&!preferences.community)reason.push('未開啟公益推薦');
        const {cost,walk}=tripTotals(candidate);
        // A known total over the limit excludes; an unknown one stays, marked and ranked lower.
        if(Number.isFinite(cap)&&cost!==null&&cost>cap)reason.push('超出預算');
        if(Number.isFinite(walkCap)&&walk!==null&&walk>walkCap)reason.push('步行超出偏好');
        const modePreference=session.transport??preferences.transport;
        if(modePreference&&modePreference!=='不限'&&!candidate.legs?.some(row=>row.mode===modePreference))reason.push('不符合指定交通方式');
        if(session.skip?.includes(id))reason.push('這次已略過');
        if(feedback.includes(id))reason.push('已標記不感興趣');
        if(reason.length){excluded.push({id,title:candidate.title,reasons:reason});continue;}
        const tags=candidate.tags??[];
        const categories=distinct([...(preferences.category??[]),...(preferences.interests??[])]);
        const matches=categories.filter(value=>tags.includes(value));
        const saved=favorites.some(f=>f.place===id);
        const firstStation=!visitedStations.has(candidate.station);
        const firstPlace=!visitedPlaces.has(id);
        const task=taskIds.some(taskId=>candidate.taskIds?.includes(taskId));
        const learned=tags.reduce((sum,tag)=>sum+Math.min(3,learnedTags[tag]??0),0);
        const familiar=(saved?4:0)+(firstPlace?0:4)+matches.length*3;
        const novelty=(firstStation?4:0)+(firstPlace?4:0)+(candidate.lowProfile===true?2:0);
        let score=2*Math.min(1,candidate.visitSeconds/3600)+(100-mode)/100*familiar+mode/100*novelty+(task?2:0)+Math.min(6,learned);
        if(preferences.setting&&preferences.setting===candidate.setting)score+=2;
        if(preferences.food&&preferences.food===candidate.food)score+=2;
        if(preferences.crowd&&preferences.crowd===candidate.crowd)score+=2;
        if(recent.includes(id))score-=12;
        if(Number.isFinite(cap)&&cost===null)score-=3;
        if(Number.isFinite(walkCap)&&walk===null)score-=3;
        const reasons=[result.source==='scheduled'?'依班表通過抵達期限檢查，出發前須重查':'已通過抵達期限檢查'];
        if(learned)reasons.push('符合已同意使用的本機收藏與造訪偏好');
        if(saved)reasons.push('已收藏');
        if(firstStation)reasons.push('沒有本站的定位造訪紀錄');
        if(matches.length)reasons.push('符合興趣：'+matches.join('、'));
        if(task)reasons.push('對應尚未完成的任務');
        if(!candidate.crowd)reasons.push('人潮未知');
        reasons.push(costLabel(candidate));
        if(walk!==null)reasons.push('步行約 '+walk+' 公尺');
        else if(Number.isFinite(walkCap))reasons.push('步行距離未確認');
        ranked.push({...candidate,score,reasons,category:tags[0]??'未知'});
    }
    const fresh=ranked.filter(item=>!recent.includes(item.id));
    const pool=fresh.length?fresh:ranked;
    for(const item of ranked.filter(row=>!pool.includes(row)))excluded.push({id:item.id,title:item.title,reasons:['最近已推薦，優先顯示其他可行地點']});
    pool.sort((a,b)=>b.score-a.score||a.arrival-b.arrival||a.id.localeCompare(b.id));
    if(random&&pool.length>1){
        const unique=pool.filter((item,i)=>pool.findIndex(row=>row.category===item.category)===i);
        const choices=unique.length>1?unique:pool;
        const picked=choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];
        pool.unshift(...pool.splice(pool.indexOf(picked),1));
    }
    return {ranked:pool,excluded,reason:pool.length?null:'目前沒有符合所選條件的探索方案'};
}

/**
 * Whole-trip cost and walking from the planned route: every fare on the way there and back plus the
 * place's admission, and every routed walking leg. Any missing piece makes the total unknown (null).
 */
export function costLabel(candidate){
    const fare=candidate.metrics?.fare,admission=candidate.price;
    const parts=[Number.isFinite(fare)?'車資 '+fare+' 元':'車資未確認',
        Number.isFinite(admission)?(admission?'門票 '+admission+' 元':'免門票'):'門票未確認'];
    const {cost}=tripTotals(candidate);
    return (cost===null?'':'約 '+cost+' 元・')+parts.join('＋');
}
export function tripTotals(candidate){
    const fare=candidate.metrics?.fare,admission=candidate.price;
    const walk=candidate.metrics?.walkMeters;
    return {cost:Number.isFinite(fare)&&Number.isFinite(admission)?fare+admission:null,
        walk:Number.isFinite(walk)?walk:null};
}
