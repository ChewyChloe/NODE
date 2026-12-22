/** Time values are epoch milliseconds. Walk and boarding durations are seconds. */
const second = 1000;
const finite = Number.isFinite;
const transitModes = new Set(['rail', 'bus', 'bike']);

function validate(request, evidence) {
    const {origin, destination, departAt, arriveBy, now, bufferSeconds, modes} = request;
    if (!origin || !destination || ![departAt, arriveBy, now, bufferSeconds].every(finite) ||
        departAt > arriveBy || bufferSeconds < 0 || !Array.isArray(modes)) {
        throw new RangeError('Invalid trip settings');
    }
    if (!['live', 'fixture', 'scheduled'].includes(evidence?.source) || !evidence.complete ||
        !finite(evidence.asOf) || !finite(evidence.validUntil) ||
        evidence.asOf > now || evidence.validUntil <= now) return false;
    if (evidence.source==='scheduled'&&(evidence.coverage?.origin!==origin||evidence.coverage?.destination!==destination||
        evidence.serviceDate!==new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(departAt)||
        evidence.serviceDate!==new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei'}).format(arriveBy))) return false;
    if (!Array.isArray(evidence.edges) || !Array.isArray(evidence.places)) return false;
    return evidence.edges.every(edge => edge.from && edge.to && (
        ['walk','bike'].includes(edge.mode) ? finite(edge.seconds) && edge.seconds > 0 :
            transitModes.has(edge.mode) && finite(edge.depart) && finite(edge.arrive) &&
            edge.depart < edge.arrive && ['on-time','delayed','cancelled'].includes(edge.status)
    ));
}

function edgeIndex(edges, field) {
    const result = new Map();
    for (const edge of edges) {
        if (!result.has(edge[field])) result.set(edge[field], []);
        result.get(edge[field]).push(edge);
    }
    return result;
}

// Each scheduled connection is scanned separately, including overtaking trains.
function search(edges, start, bound, reverse = false) {
    const key = reverse ? 'to' : 'from';
    const adjacent = edgeIndex(edges, key);
    const labels = new Map([[start, {time:bound, legs:[]}]]);
    const pending = new Set([start]);
    while (pending.size) {
        const node = [...pending].reduce((a,b) => (reverse
            ? labels.get(b).time > labels.get(a).time
            : labels.get(b).time < labels.get(a).time) ? b : a);
        pending.delete(node);
        const here = labels.get(node);
        for (const edge of adjacent.get(node) ?? []) {
            const other = reverse ? edge.from : edge.to;
            const boarding = (edge.mode === 'walk' ? 0 : 120 * second);
            let depart, arrive;
            if (edge.mode === 'walk' || edge.mode === 'bike') {
                depart = reverse ? here.time - edge.seconds * second : here.time + boarding;
                arrive = depart + edge.seconds * second;
            } else {
                ({depart, arrive} = edge);
                if (reverse ? arrive > here.time : depart < here.time + boarding) continue;
            }
            const time = reverse ? depart - boarding : arrive;
            const previous = labels.get(other);
            if (previous && (reverse ? previous.time >= time : previous.time <= time)) continue;
            const leg = {...edge, depart, arrive};
            const legs = reverse ? [leg,...here.legs] : [...here.legs,leg];
            labels.set(other, {time, legs});
            pending.add(other);
        }
    }
    return labels;
}

function withWaiting(legs, start) {
    return legs.flatMap(leg => {
        const wait = leg.depart > start ? [{mode:'wait',from:leg.from,to:leg.from,fromLabel:leg.fromLabel,toLabel:leg.fromLabel,depart:start,arrive:leg.depart}] : [];
        start = leg.arrive;
        return [...wait,leg];
    });
}

function routeMetrics(legs) {
    const walking=legs.filter(leg=>leg.mode==='walk');
    const transport=legs.filter(leg=>transitModes.has(leg.mode));
    const sum=(rows,key)=>rows.every(row=>finite(row[key])&&row[key]>=0)?rows.reduce((total,row)=>total+row[key],0):null;
    return {walkMeters:sum(walking,'meters'),fare:sum(transport,'fare'),
        transfers:Math.max(0,transport.length-1),
        waitSeconds:legs.filter(leg=>leg.mode==='wait').reduce((total,leg)=>total+(leg.arrive-leg.depart)/second,0)};
}

function withinLimits(metrics,request) {
    // Only a known total over the limit rules a route out; unknown totals stay and are shown as unconfirmed.
    return (!finite(request.maxWalkMeters)||metrics.walkMeters===null||metrics.walkMeters<=request.maxWalkMeters) &&
        (!finite(request.maxFare)||metrics.fare===null||metrics.fare<=request.maxFare);
}

export function planTrip(request, evidence) {
    const {origin,destination,departAt,arriveBy,now,bufferSeconds,modes,preferredPlace,activePlace} = request;
    const source = evidence?.source ?? 'unavailable';
    const transportMarginSeconds = source==='scheduled' && finite(evidence.transportMarginSeconds)
        ? Math.max(0,evidence.transportMarginSeconds) : 0;
    const result = {source,mode:'BROWSE_ONLY',transportMarginSeconds,estimatedTransfer:Boolean(evidence?.estimatedTransfer),estimatedBoarding:Boolean(evidence?.estimatedBoarding),provider:evidence?.provider,asOf:evidence?.asOf ?? null, validUntil:evidence?.validUntil ?? null, baseline:null,recommendations:[]};
    if (!validate(request,evidence)) return {...result,status:'unknown',reason:'交通或時刻資料缺漏／過期'};
    const cutoff = arriveBy - (bufferSeconds + transportMarginSeconds) * second;
    const start = Math.max(departAt,now);
    const edges = evidence.edges.filter(edge => edge.status !== 'cancelled' &&
        (edge.mode === 'walk' || modes.includes(edge.mode)) && (edge.mode!=='bike'||edge.validUntil>now));
    const returnSearch = search(edges,destination,cutoff,true);
    const reachable = search(edges,origin,start);
    const direct = reachable.get(destination);
    if (!direct || direct.time > cutoff) return source==='scheduled'
        ? {...result,status:'unknown',reason:'在已核對的班表中找不到符合期限的班次'}
        : {...result,status:'infeasible',reason:'無法在期限與緩衝內抵達'};
    const directLegs=withWaiting(direct.legs,start);
    const metrics=routeMetrics(directLegs);
    if(!withinLimits(metrics,request))return {...result,status:'unknown',reason:'目前最快方案超出步行或預算限制，或缺少可核對的交通費用。'};
    result.mode={scheduled:'SCHEDULED',live:'LIVE',fixture:'DEMO'}[source];
    if(directLegs.some(leg=>leg.mode==='bike'))result.validUntil=Math.min(result.validUntil,...directLegs.filter(leg=>leg.mode==='bike').map(leg=>leg.validUntil));
    result.baseline = {depart:start,arrival:direct.time,durationSeconds:(direct.time-start)/second,legs:directLegs,metrics};
    // Latest time to leave the origin and still arrive before the cutoff (buffer included), from the same verified edges.
    // Last departure of the service day that still reaches the destination, whatever the deadline.
    const lastService=search(edges.filter(edge=>edge.mode!=='bike'),destination,Infinity,true).get(origin)?.legs.find(leg=>transitModes.has(leg.mode));
    result.lastService=lastService?{depart:lastService.depart,mode:lastService.mode,providerId:lastService.providerId??null}:null;
    const latest=returnSearch.get(origin)?.time;
    result.latestDepart=Number.isFinite(latest)&&latest>=start?latest:start;
    if(directLegs.some(leg=>leg.mode==='bike')){
        const fallback=search(edges.filter(leg=>leg.mode!=='bike'),origin,start).get(destination);
        if(fallback&&fallback.time<=cutoff){
            const legs=withWaiting(fallback.legs,start);
            const metrics=routeMetrics(legs);
            if(withinLimits(metrics,request))result.fallback={depart:start,arrival:fallback.time,durationSeconds:(fallback.time-start)/second,legs,metrics};
        }
    }
    const recommendations = [];
    for (const place of evidence.places) {
        if (preferredPlace && preferredPlace !== place.id && !request.allowAlternatives) continue;
        if (!(place.openState==='confirmed'||source==='scheduled'&&place.openState==='scheduled')) continue;
        const inbound = reachable.get(place.id);
        const outbound = returnSearch.get(place.id);
        if (!inbound || !outbound || ![place.open,place.close,place.minimumSeconds,place.desiredSeconds].every(finite) ||
            place.minimumSeconds <= 0 || place.desiredSeconds < place.minimumSeconds) continue;
        // A non-active excursion must have verified station-to-place and return walk legs.
        const entry = inbound.legs.at(-1);
        const exit = outbound.legs[0];
        const reachedByTransit = inbound.legs.some(leg => transitModes.has(leg.mode)) || origin === place.station;
        if (place.id !== activePlace && (!reachedByTransit || entry?.mode !== 'walk' || entry.from !== place.station)) continue;
        if (exit?.mode !== 'walk' || exit.to !== place.station) continue;
        const visitStarts = Math.max(place.open,inbound.time);
        const localWeather=evidence.weatherByStation?.[place.station];
        if(place.outdoor&&(localWeather?.validUntil>visitStarts?localWeather.rain:evidence.rain)!=='dry')continue;
        const leaveBy = Math.min(outbound.time,place.close);
        const capacity = Math.floor((leaveBy-visitStarts)/second);
        const requestedStay=[900,1800,3600,5400].includes(request.minimumStaySeconds)?request.minimumStaySeconds:0;
        const minimum = place.id === activePlace ? 60 : Math.max(place.minimumSeconds,requestedStay);
        const remaining = place.id === activePlace ? Math.max(0,request.remainingVisitSeconds ?? place.desiredSeconds) : Math.max(place.desiredSeconds,requestedStay);
        if (!finite(remaining) || Math.min(capacity,remaining) < minimum) continue;
        const visitSeconds = Math.min(capacity,remaining);
        const leave = visitStarts + visitSeconds * second;
        // Re-run forwards at the actual departure to catch an earlier available connection.
        const back = search(edges,place.id,leave).get(destination);
        if (!back || back.time > cutoff) continue;
        const legs=[...withWaiting(inbound.legs,start),...withWaiting([{mode:'visit',from:place.id,to:place.id,depart:visitStarts,arrive:leave}],inbound.time),
            ...withWaiting(back.legs,leave)];
        const metrics=routeMetrics(legs);
        if(!withinLimits(metrics,request))continue;
        const slack = (cutoff-back.time)/second;
        recommendations.push({
            id:place.id,station:place.station,title:place.title,openState:place.openState,tags:place.tags,price:place.price,walkMeters:place.walkMeters,
            setting:place.setting,crowd:place.crowd,food:place.food,lowProfile:place.lowProfile,charity:place.charity,safety:place.safety,taskIds:place.taskIds,visitStarts,visitSeconds,capacitySeconds:capacity,leave,leaveBy,
            arrival:back.time,slackSeconds:slack,
            risk:slack < 600 || [...inbound.legs,...back.legs].some(leg=>leg.status==='delayed') ? 'elevated' : 'normal',
            action:visitSeconds < remaining ? 'shorten' : preferredPlace && place.id !== preferredPlace ? 'replace' : 'explore',
            legs,metrics
        });
    }
    recommendations.sort((a,b) => Number(b.id===preferredPlace)-Number(a.id===preferredPlace) ||
        Number((evidence.places.find(p=>p.id===b.id)?.tags ?? []).includes(request.preference))-
        Number((evidence.places.find(p=>p.id===a.id)?.tags ?? []).includes(request.preference)) ||
        b.visitSeconds-a.visitSeconds || a.arrival-b.arrival);
    const cutoffForBike=recommendations.flatMap(option=>option.legs.filter(leg=>leg.mode==='bike').map(leg=>leg.validUntil));
    if(cutoffForBike.length)result.validUntil=Math.min(result.validUntil,...cutoffForBike);
    return {...result,status:recommendations.length?'feasible':'direct-only',recommendations,
        reason:recommendations.length?null:source==='scheduled'?'班表與開放資料下沒有符合期限的探索方案，建議直接前往。':'目前沒有符合期限、營業及交通限制的探索'};
}
