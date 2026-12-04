import {activeCommunity,communityFeed} from './community-data.js';
import {meetingOptions,sharedMeeting} from './meeting.js';
import {placeStatus} from './local-intelligence.js';
import {calendarWindow} from './calendar-import.js';
import {advisoryFor} from './place-intelligence.js';
import {badgeProgress} from './badge-rules.js';
import {guideText} from './guide-content.js';
import {planTrip} from '../planning/engine.js';
import {compareJourney,journeyDecision} from '../planning/guardian.js';
import {newJourney} from '../planning/journey.js';
import {localDay} from '../local/domain.js';

const id={type:'string',pattern:'^[a-zA-Z0-9_:-]{1,80}$'};
const text={type:'string',minLength:1,maxLength:100};
const instant={type:'integer',minimum:0};
const object=(properties={})=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const models={object:{type:'object'},array:{type:'array'}};
const find=(items,id)=>items.find(row=>row.id===id)??null;
const available=(ctx)=>ctx.evidence?.complete&&ctx.evidence.asOf<=ctx.now&&ctx.evidence.validUntil>ctx.now&&
    (ctx.sandbox||!ctx.evidence.archive&&ctx.evidence.source!=='fixture');
const search=(items,q)=>items.filter(item=>(item.name??item.title??'').toLocaleLowerCase('zh-TW').includes(q.toLocaleLowerCase('zh-TW'))).slice(0,20)
    .map(row=>({id:row.id,name:row.name??row.title,source:row.source??null}));

function spec(scope,source,input,run,output='object',confirmation=false){
    return {scope,source,input:object(input),outputSchema:{anyOf:[models[output],{type:'null'}]},
        confirmation,effect:confirmation?'使用者確認後寫入本機資料':'唯讀',run};
}

const tools={
    get_group_meetings:spec('transit:read','共遊同意與交通快照',{minutes:{type:'integer',minimum:5,maximum:180}},(a,c)=>
        meetingOptions(c.groupMembers??[],c.evidence,{now:c.now,demo:!!c.sandbox,stayMinutes:a.minutes}).map(option=>({
            ...sharedMeeting(option),title:option.title,source:option.source
        })),'array'),
    get_place_history:spec('catalog:read','地方文化資料',{id},(a,c)=>
        (c.catalog.knowledge??[]).filter(row=>row.place===a.id).map(row=>({title:row.name,year:row.year,summary:row.summary,source:row.source})),'array'),
    get_community_opportunities:spec('catalog:read','已核對公益資料快照',{},(_,c)=>
        activeCommunity(communityFeed,{now:c.now,optedIn:c.communityOptIn,demo:c.sandbox,stationIds:c.stationIds??[]})
            .map(row=>({title:row.title,startsAt:row.startsAt,endsAt:row.endsAt,source:row.source})),'array'),
    get_weather_context:spec('transit:read','已核對天氣快照',{},(_,c)=>
        c.weather?.validUntil>c.now&&c.weather.observedAt<=c.now?c.weather:null),
    get_corridor_events:spec('catalog:read','已核對沿線活動快照',{},(_,c)=>
        (c.activities??[]).filter(row=>row.checkedAt<=c.now&&row.validUntil>c.now),'array'),
    get_next_calendar_event:spec('calendar:read','本機行事曆',{},(_,c)=>{
        const item=calendarWindow(c.data,c.now)?.next;
        return item?{id:item.id,title:item.title,at:item.at,location:item.location}:null;
    }),
    get_available_time_window:spec('calendar:read','本機行事曆',{},(_,c)=>{
        const value=calendarWindow(c.data,c.now);
        return value?{deadline:value.deadline,freeFrom:value.freeFrom,freeMinutes:value.freeMinutes}:null;
    }),
    get_journey_status:spec('journey:read','本機行程',{id},(a,c)=>{
        const journey=find(c.data.journeys,a.id);
        return journey?{id:journey.id,status:journey.status,deadline:journey.deadline,source:journey.source}:null;
    }),
    get_transit_evidence:spec('transit:read','已驗交通快照',{},(_,c)=>available(c)?{
        provider:c.evidence.provider??null,asOf:c.evidence.asOf,validUntil:c.evidence.validUntil,mode:c.evidence.source,
        archive:Boolean(c.evidence.archive),coverage:c.evidence.coverage??null
    }:null),
    search_stations:spec('catalog:read','已核對站點',{query:text},(a,c)=>search(c.catalog.rail,a.query),'array'),
    search_places:spec('catalog:read','已核對地點',{query:text},(a,c)=>search(c.catalog.places,a.query),'array'),
    search_local_events:spec('catalog:read','地方活動快照',{query:text},(a,c)=>search(c.catalog.events,a.query),'array'),
    check_place_status:spec('catalog:read','已核對公告與地方資料',{id},(a,c)=>{
        const place=find(c.catalog.places,a.id);
        if(!place)return null;
        const result=advisoryFor(c.notices??[],{id:a.id,day:localDay(c.now)});
        const verified=placeStatus(place.intelligence,{id:a.id,now:c.now});
        return {status:result.blocks?result.status:verified.state,blocks:result.blocks||verified.blocks};
    }),
    calculate_exploration_options:spec('transit:read','規劃引擎與已驗交通快照',{},(_,c)=>
        available(c)&&c.request?planTrip({...c.request,now:c.now},c.evidence):null),
    compare_routes:spec('transit:read','同快照的直達和探索方案',{},(_,c)=>{
        if(!available(c)||!c.request)return null;
        const result=planTrip({...c.request,now:c.now},c.evidence);
        return result.baseline?result.recommendations.map(option=>({id:option.id,...compareJourney(result.baseline.legs,option.legs)})):null;
    },'array'),
    replan_journey:spec('journey:read','本機行程及已驗交通快照',{id},(a,c)=>{
        if(!c.permissions.has('transit:read'))throw new Error('DENIED');
        const journey=find(c.data.journeys,a.id);
        return journey?journeyDecision({journey,request:c.request,evidence:available(c)?c.evidence:null,now:c.now,replay:c.sandbox,
            event:find(c.data.events,journey.eventId)}):null;
    }),
    get_local_story:spec('catalog:read','地方故事資料',{id},(a,c)=>{
        const place=find(c.catalog.places,a.id),station=place&&find(c.catalog.rail,place.station);
        return station?{text:guideText(station,place,30),source:place.source}:null;
    }),
    get_user_preferences:spec('preferences:read','本機偏好',{},(_,c)=>({interests:c.data.profile.interests,buffer:c.data.profile.buffer,
        recommendation:c.data.profile.recommendation??null})),
    save_place:spec('favorites:write','已核對地點與本機收藏',{id},(a,c)=>{
        if(!find(c.catalog.places,a.id))throw new Error('NOT_FOUND');
        return {placeId:a.id};
    },'object',true),
    create_journey_draft:spec('journey:write','本機行程草稿',{origin:id,destination:id,depart:instant,deadline:instant,buffer:{type:'integer',minimum:0,maximum:120}},(a,c)=>{
        if(a.depart<c.now||[a.origin,a.destination].some(value=>!find(c.catalog.rail,value)&&!find(c.catalog.places,value)))throw new Error('INVALID_INPUT');
        return newJourney({...a,id:c.commandId},c.now);
    },'object',true),
    get_exploration_history:spec('history:read','正式探索紀錄',{},(_,c)=>c.data.visits.filter(row=>row.origin!=='demo')
        .slice(-20).map(row=>({id:row.id,station:row.station,date:row.date})),'array'),
    get_achievement_progress:spec('history:read','本機徽章規則',{id},(a,c)=>badgeProgress(c.data,a.id,localDay(c.now)))
};

function matches(schema,value){
    if(schema.anyOf)return schema.anyOf.some(item=>matches(item,value));
    if(schema.type==='null')return value===null;
    if(schema.type==='array')return Array.isArray(value);
    if(schema.type==='integer')return Number.isSafeInteger(value)&&value>=schema.minimum&&value<=(schema.maximum??Infinity);
    if(schema.type==='string')return typeof value==='string'&&value.length>=(schema.minLength??0)&&value.length<=(schema.maxLength??Infinity)&&
        (!schema.pattern||new RegExp(schema.pattern).test(value));
    if(!value||typeof value!=='object'||Array.isArray(value))return false;
    if(!schema.properties)return true;
    return Object.keys(value).length===schema.required.length&&schema.required.every(key=>
        Object.hasOwn(value,key)&&matches(schema.properties[key],value[key]));
}

export const agentToolSchema=Object.fromEntries(Object.entries(tools).map(([name,{run,...schema}])=>[name,
    {...schema,validity:schema.source.includes('快照')?'使用來源有效期限':'執行當下讀取',
        errors:['INVALID_INPUT','DENIED','NOT_FOUND','FAILED','CONFIRMATION_REQUIRED'] }]));

export function runAgentTool(name,args,ctx){
    const error=code=>({ok:false,error:code});
    if(!Object.hasOwn(tools,name))return error('NOT_FOUND');
    const tool=tools[name];
    if(!ctx.permissions?.has(tool.scope))return error('DENIED');
    if(!matches(tool.input,args))return error('INVALID_INPUT');
    try{
        const value=tool.run(args,ctx);
        if(!matches(tool.outputSchema,value))return error('FAILED');
        if(tool.confirmation)return {ok:false,error:'CONFIRMATION_REQUIRED',
            proposal:{name,arguments:structuredClone(args),preview:value}};
        return {ok:true,value,source:tool.source,checkedAt:ctx.now,validUntil:name==='get_weather_context'?value?.validUntil??null:name==='get_corridor_events'?(value.length?Math.min(...value.map(row=>row.validUntil)):null):tool.source.includes('快照')&&available(ctx)?ctx.evidence.validUntil:null};
    }catch(failure){
        return error(['INVALID_INPUT','DENIED','NOT_FOUND'].includes(failure.message)?failure.message:'FAILED');
    }
}
