import {advisoryFor} from './place-intelligence.js';
import {localDay} from '../local/domain.js';
import {runAgentTool} from './agent-tools.js';

export const localCompanionProvider={
    mode:'rules',
    interpret(value){
        if(typeof value!=='string'||!value.trim()||value.length>200)return null;
        const text=value.trim();
        if(/共遊|見面|集合|都順路/.test(text))return {kind:'meeting',minutes:/一小時|1\s*小時/.test(text)?60:/半小時/.test(text)?30:null};
        if(/公益|志工|捐血/.test(text))return {kind:'community'};
        if(/整理.*今昔|今昔.*紀錄/.test(text))return {kind:'history-book'};
        if(/以前|歷史|時光機/.test(text))return {kind:'heritage'};
        if(/開嗎|營業嗎|公休/.test(text))return {kind:'place-status'};
        if(/展覽|市集|活動/.test(text)&&/今天|沿路|現在|免費|參加/.test(text))
            return {kind:'events',query:/市集/.test(text)?'市集':/展覽/.test(text)?'展覽':'活動',
                free:/免費|不想花錢/.test(text),running:/現在|立刻|現在就/.test(text)};
        if(/書店/.test(text)&&/找|推薦/.test(text))return {kind:'bookstore',novel:/沒去過|從未/.test(text)};
        if(/日誌|整理.*旅程/.test(text))return {kind:'journal'};
        if(/錯過|沒搭上/.test(text))return {kind:'replan'};
        if(/不要探索|直接.*(?:學校|目的地)/.test(text))return {kind:'direct'};
        if(/下車.*遲到/.test(text))return {kind:'safety'};
        if(!/去哪|推薦|想|空檔|分鐘|半小時|逛|晃/.test(text))return null;
        const minutes=text.match(/(\d{1,3})\s*分鐘/);
        const chinese=text.match(/([二三四五六七八九])?十([一二三四五六七八九])?分鐘/);
        const digits='零一二三四五六七八九';
        return {kind:'explore',indoor:/下雨|室內/.test(text),novel:/沒去過|從未/.test(text),
            maxFare:/不想花錢|免費/.test(text)?0:null,
            maxWalkMeters:/不要走太遠|不想走太遠|少走/.test(text)?600:null,
            minutes:/半小時/.test(text)?30:minutes?Number(minutes[1]):chinese?10*(chinese[1]?digits.indexOf(chinese[1]):1)+(chinese[2]?digits.indexOf(chinese[2]):0):null,
            interests:['書店','美術館'].filter(name=>text.includes(name)),
            explicitDeadline:/\d\s*[點時]|[一二三四五六七八九十]+點/.test(text)};
    }
};

export function companionReply(text,context,provider=localCompanionProvider){
    let intent;
    try{intent=provider.interpret(text);}catch{intent=localCompanionProvider.interpret(text);}
    return replyFromIntent(intent,context);
}

const kinds=new Set(['explore','journal','replan','direct','safety','events','place-status','bookstore','meeting','community','heritage','history-book']);
const allowedInterests=new Set(['書店','美術館']);
const flags=['indoor','novel','free','running','explicitDeadline'];
const isIntent=intent=>intent&&kinds.has(intent.kind)&&
    flags.every(flag=>intent[flag]==null||typeof intent[flag]==='boolean')&&
    (intent.query==null||['活動','展覽','市集'].includes(intent.query))&&
    (intent.minutes==null||Number.isInteger(intent.minutes)&&intent.minutes>=0&&intent.minutes<=999)&&
    (intent.maxWalkMeters==null||Number.isInteger(intent.maxWalkMeters)&&intent.maxWalkMeters>=0&&intent.maxWalkMeters<=100000)&&
    (intent.maxFare==null||intent.maxFare===0)&&
    (intent.interests==null||Array.isArray(intent.interests)&&intent.interests.every(term=>allowedInterests.has(term)));

export async function submitCompanionIntent(text,context,provider=localCompanionProvider){
    if(typeof text!=='string'||!text.trim()||text.length>200)return replyFromIntent(null,context);
    let intent;
    try{intent=await provider.interpret(text);}catch{intent=null;}
    const accepted=isIntent(intent);
    const parsed=accepted?intent:localCompanionProvider.interpret(text);
    const answer=replyFromIntent(parsed,{...context,utterance:text});
    return {...answer,mode:accepted&&provider.mode==='external'?'external':'rules'};
}

function replyFromIntent(intent,context){
    if(!isIntent(intent))return {message:'請描述想找的地方、可用時間，或目前遇到的交通問題。'};
    if(intent.kind==='meeting'){
        const options=runAgentTool('get_group_meetings',{minutes:intent.minutes??context.meetingMinutes??20}, {...context,permissions:new Set(['transit:read'])}).value??[];
        return {message:options.length?'可核對的共遊地點：'+options.map(row=>row.title).join('、'):'請先在共遊確認雙方的地點、時段和邀請同意，再核對班次。',route:'core-group'};
    }
    if(intent.kind==='community'){
        const rows=runAgentTool('get_community_opportunities',{}, {...context,permissions:new Set(['catalog:read'])}).value??[];
        return {message:rows.length?rows.map(row=>row.title).join('、'):'可在公益頁自願開啟並查詢經核對的場次。',route:'local-community'};
    }
    if(intent.kind==='heritage'||intent.kind==='history-book'){
        const place=context.catalog?.places.find(row=>context.utterance?.includes(row.name)||row.id===context.historyPlace);
        const rows=place?runAgentTool('get_place_history',{id:place.id},{...context,permissions:new Set(['catalog:read'])}).value??[]:[];
        return {message:intent.kind==='history-book'?'可在時光機選擇有權使用的同地今昔照片，再加入私人繪本。':
            rows[0]?.summary??'可在時光機瀏覽已核對的地方故事與史料來源。',source:rows[0]?.source,route:'local-time'};
    }
    if(['events','place-status','bookstore'].includes(intent.kind))return localReply(intent,context);
    if(intent.kind==='journal')return {message:'可以從城市日誌整理今天的探索。',route:'local-journal'};
    if(['replan','safety'].includes(intent.kind)){
        return {message:'先在行程守護核對所在站點和後續班次，才能判斷是否來得及。',route:'core-journeys'};
    }
    if(!context.request||intent.explicitDeadline){
        return {message:'先在行程設定確認起訖站與抵達期限，再用交通資料檢查。',route:'plan'};
    }
    const request={...context.request};
    if(Number.isFinite(context.calendar?.deadline))request.arriveBy=Math.min(request.arriveBy,context.calendar.deadline);
    if(Number.isFinite(context.preferences?.walkMeters))
        request.maxWalkMeters=Math.min(request.maxWalkMeters??Infinity,context.preferences.walkMeters);
    if(Number.isFinite(context.preferences?.budget))
        request.maxFare=Math.min(request.maxFare??Infinity,context.preferences.budget);
    if(intent.maxWalkMeters!==null&&intent.maxWalkMeters!==undefined)
        request.maxWalkMeters=Math.min(request.maxWalkMeters??Infinity,intent.maxWalkMeters);
    if(intent.maxFare===0)request.maxFare=0;
    if(intent.minutes!==null&&intent.minutes!==undefined)request.arriveBy=Math.min(request.arriveBy,context.now+intent.minutes*60000);
    if(request.arriveBy<=Math.max(request.departAt,context.now))return {message:'這次可用時間不足，請先核對直接前往的班次。',route:'plan'};
    const env={permissions:new Set(['transit:read']),evidence:context.evidence,request,now:context.now,weather:context.weather};
    const weather=runAgentTool('get_weather_context',{},env).value;
    const places=(context.evidence?.places??[]).filter(place=>
        !advisoryFor(context.notices??[],{id:place.id,day:localDay(request.departAt)}).blocks&&
        !(weather?.rain==='rain'&&weather.station===place.station&&place.outdoor&&localDay(request.departAt)===localDay(context.now))&&
        (!(intent.indoor||context.preferences?.setting==='室內')||place.outdoor===false)&&
        (!intent.novel||context.visitedStations instanceof Set&&!context.visitedStations.has(place.station))&&
        (!intent.interests?.length||intent.interests.some(term=>[place.title,...place.tags??[]].join(' ').includes(term))));
    const evidence=context.evidence?{...context.evidence,places:intent.kind==='direct'?[]:places}:null;
    const response=runAgentTool('calculate_exploration_options',{},{
        ...env,evidence
    });
    const result=response.value;
    if(!result?.baseline)return {message:result?.reason??'交通證據不足或已過期，抵達時間待確認。',route:'plan'};
    if(intent.kind==='direct')return {message:'有可核對的直接前往方案。請在規劃頁確認班次。',route:'plan',result};
    if(!result.recommendations.length)return {message:'目前沒有符合條件的探索方案，可以先看直接前往的路線。',route:'plan',result};
    return {message:result.mode==='SCHEDULED'?'以下依班表推估，出發前請重新核對。':'以下依有效交通資料計算。',
        route:'core-lens',result};
}

function localReply(intent,context){
    const catalog=context.catalog;
    if(!catalog)return {message:'地方資料暫時無法核對。',route:'core-local-places'};
    const env={permissions:new Set(['catalog:read']),now:context.now,catalog,notices:context.notices,
        activities:context.activities??[]};
    if(intent.kind==='events'){
        const rows=runAgentTool('get_corridor_events',{},env).value??[];
        const choices=rows.filter(row=>(!intent.query||intent.query==='活動'||[row.title,row.category].some(value=>value?.includes(intent.query)))&&
            (!intent.free||row.price==='免費')&&(!intent.running||row.windowState==='open'));
        return {title:'沿線活動',message:choices.length?'找到可核對的活動資料。入場和行程仍需確認。':'目前沒有符合所需時段或入場條件的沿線活動證據。',
            route:'local-activities',localItems:choices.slice(0,3).map(row=>row.title)};
    }
    if(intent.kind==='bookstore'){
        const rows=runAgentTool('search_places',{query:'書店'},env).value??[];
        const choices=rows.filter(row=>!intent.novel||context.visitedPlaces instanceof Set&&!context.visitedPlaces.has(row.id));
        return {title:'沿線書店',message:intent.novel&&!(context.visitedPlaces instanceof Set)?'如要核對曾去過的書店，可先開啟探索紀錄權限。':
            choices.length?'這些是地方資料候選，當日營業與步行路線請再核對。':'目前沒有符合條件的已查證書店資料。',
            route:'core-local-places',localItems:choices.slice(0,3).map(row=>row.name)};
    }
    const matches=catalog.places.filter(row=>[row.name,...row.venueAliases??[]].some(name=>name&&context.utterance?.includes(name)));
    if(matches.length!==1)return {title:'核對營業資訊',message:'請輸入完整店名或場館名稱，才能核對正確地點。',route:'core-local-places'};
    const place=matches[0];
    const row=runAgentTool('check_place_status',{id:place.id},env).value;
    const status=({open:'查到官方當日開放證據。',closed:'查到適用的休業證據。',hold:'本機已核對公告顯示異動。',
        restricted:'資料顯示有入場限制。',conflict:'資料來源有衝突，暫停推薦。'})[row?.status]??'目前沒有足以確認當日營業的證據。';
    return {title:place.name,message:status,route:'core-local-places',station:place.station,source:place.source};
}
