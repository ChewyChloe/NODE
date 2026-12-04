import {calendarPlanCurrent} from '../planning/handoff.js';
import {currentWeather, corridorActivities, windowRide} from './context-evidence.js';
import {calendarWindow} from './calendar-import.js';
import {localDay} from '../local/domain.js';

export function buildCompanionContext(data,{now=Date.now(),handoff,weatherSample,catalog,activityFeed,online=true,demo=false}={}){
    const calendar=calendarWindow(data,now);
    const result=handoff?.result;
    const usable=online&&!demo&&result?.validUntil>now&&result.asOf<=now&&
        ['live','scheduled'].includes(result.source)&&Boolean(handoff.evidence?.complete)&&!handoff.evidence.archive&&
        calendarPlanCurrent(handoff.trip?.calendarPlan,data.events);
    const day=localDay(now);
    const interests=[...new Set([...(data.profile.interests??[]),...(data.profile.recommendation?.category??[])])];
    const active=data.journeys.filter(row=>['commuting','exploring','warning','replanning','paused'].includes(row.status));
    const journey=active.find(row=>row.id===handoff?.journeyId)??active.at(-1);
    const visits=data.visits?.filter(row=>row.origin==='device'&&row.kind==='visit')??[];
    const weather=currentWeather(weatherSample??handoff?.weather,{now,online:online&&!demo,
        station:(weatherSample??handoff?.weather)?.station});
    const notices=data.announcementDrafts??[];
    const activities=online&&!demo&&catalog?corridorActivities({feed:activityFeed,catalog,
        stationIds:usable?handoff.stationIds:[],interests,notices,now}):[];
    return {
        asOf:now,demo,day,
        canWriteJournal:data.journeys.some(row=>{
            const ended=row.history?.at(-1)?.at;
            return row.status==='completed'&&row.visitIds.length>0&&Number.isFinite(ended)&&ended<=now&&localDay(ended)===day;
        })&&!data.entries?.some(row=>row.date===day),
        quietHour:new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',hourCycle:'h23'}).format(now),
        activeJourney:Boolean(journey),
        journey:journey?{id:journey.id,phase:journey.status,deadline:journey.deadline,source:journey.source}:null,
        ride:windowRide(journey,{now,online:online&&!demo}),
        weather,activities,
        visitedStations:[...new Set(visits.map(row=>row.station))],
        visitedPlaces:[...new Set(visits.map(row=>row.place).filter(Boolean))],
        commute:calendar?.commute?{origin:calendar.commute.origin,destination:calendar.commute.destination,
            confidence:'local-calendar'}:null,
        notices,
        preferences:{...data.profile.recommendation,community:data.profile.community===true},
        calendar:calendar?{deadline:calendar.deadline,freeMinutes:calendar.freeMinutes,confidence:'local-calendar'}:null,
        transit:usable?{confidence:result.source,checkedAt:result.asOf,validUntil:result.validUntil,
            options:result.recommendations??[],direct:result.baseline}:null,
        bufferMinutes:data.profile.buffer,
        interests,
        favoriteIds:data.favorites.map(row=>row.place)
    };
}

export function companionSuggestion(context,{paused=false,dismissed=false,history}={}){
    const hour=Number(context.quietHour);
    if(context.demo||paused||dismissed||context.activeJourney||hour<7||hour>=22||
        history?.dismissedDay===context.day||history?.openedAt<=context.asOf&&context.asOf-history.openedAt<3600000)return null;
    const favorite=context.transit?.options.find(option=>context.favoriteIds.includes(option.id)&&option.visitSeconds>=900);
    if(favorite){
        const time=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
        return {kind:'favorite-window',title:'這條路線可以順訪收藏',
            body:favorite.title+'・可停 '+Math.floor(favorite.visitSeconds/60)+' 分鐘，最晚 '+time.format(favorite.leaveBy)+' 離開'+
                (context.transit.confidence==='scheduled'?'。班表推估，出發前請重查。':'。'),
            action:'查看目前方案',route:'core-lens'};
    }
    if(context.calendar?.freeMinutes>=30){
        return {kind:'calendar-gap',title:'下一個行程前有空檔',body:
            '行事曆顯示 '+context.calendar.freeMinutes+' 分鐘空檔，先核對交通和抵達期限。',
            action:'核對行程與交通',route:'plan'};
    }
    const event=context.activities?.[0];
    if(event)return {kind:'corridor-event',eventId:event.id,title:'沿線有感興趣的活動',
        body:event.title+'。活動資訊供瀏覽，停留時間和交通仍待規劃。',
        action:'查看活動',route:'local-activities'};
    if(context.canWriteJournal)return {kind:'journal',title:'把今天的探索記下來',
        body:'今天有已完成且連結到打卡的行程，可以留下一筆本機日誌。',
        action:'開啟城市日誌',route:'local-journal'};
    return null;
}

export function contextCompanionMood(context){
    if(context.demo)return null;
    if(['warning','replanning'].includes(context.journey?.phase))return 'traffic';
    if(context.weather?.rain==='rain')return 'rain';
    if(context.journey?.phase==='commuting')return 'walking';
    if(context.journey?.phase==='exploring'||context.transit?.options.length)return 'exploring';
    if(context.canWriteJournal)return 'happy';
    return null;
}
