import {eventFingerprint} from './journey.js';

const taipeiInstant=value=>Date.parse(value+'+08:00');

export function calendarPlanCurrent(plan,events){
    return !plan?.eventId||events.some(event=>event.id===plan.eventId&&eventFingerprint(event)===plan.eventVersion);
}

export function withinCalendarPlan(plan,departAt,arriveBy){
    return !plan||departAt>=taipeiInstant(plan.depart)&&arriveBy<=taipeiInstant(plan.arrive);
}

export function currentTrafficHandoff(plan,events,now,online){
    return Boolean(online&&['live','scheduled'].includes(plan?.result?.source)&&!plan.evidence?.archive&&
        plan.result.asOf<=now&&plan.result.validUntil>now&&calendarPlanCurrent(plan.trip?.calendarPlan,events)&&
        withinCalendarPlan(plan.trip?.calendarPlan,plan.request.departAt,plan.request.arriveBy));
}
