/** Time values are epoch milliseconds. Walk and boarding durations are seconds. */
const second = 1000;
const finite = Number.isFinite;
const transitModes = new Set(['rail', 'bus']);

function validate(request, evidence) {
    const {origin, destination, departAt, arriveBy, now, bufferSeconds, modes} = request;
    if (!origin || !destination || ![departAt, arriveBy, now, bufferSeconds].every(finite) ||
        departAt > arriveBy || bufferSeconds < 0 || !Array.isArray(modes)) {
        throw new RangeError('Invalid trip settings');
    }
    if (!['live', 'fixture'].includes(evidence?.source) || !evidence.complete ||
        !finite(evidence.asOf) || !finite(evidence.validUntil) ||
        evidence.asOf > now || evidence.validUntil <= now) return false;
    if (!Array.isArray(evidence.edges) || !Array.isArray(evidence.places)) return false;
    return evidence.edges.every(edge => edge.from && edge.to && (
        edge.mode === 'walk' ? finite(edge.seconds) && edge.seconds > 0 :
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
            if (edge.mode === 'walk') {
                depart = reverse ? here.time - edge.seconds * second : here.time;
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
        const wait = leg.depart > start ? [{mode:'wait',from:leg.from,to:leg.from,depart:start,arrive:leg.depart}] : [];
        start = leg.arrive;
        return [...wait,leg];
    });
}

export function planTrip(request, evidence) {
    const {origin,destination,departAt,arriveBy,now,bufferSeconds,modes,preferredPlace,activePlace} = request;
    const source = evidence?.source ?? 'unavailable';
    const result = {source,asOf:evidence?.asOf ?? null, validUntil:evidence?.validUntil ?? null, baseline:null,recommendations:[]};
    if (!validate(request,evidence)) return {...result,status:'unknown',reason:'交通或時刻資料缺漏／過期'};
    const cutoff = arriveBy - bufferSeconds * second;
    const start = Math.max(departAt,now);
    const edges = evidence.edges.filter(edge => edge.status !== 'cancelled' &&
        (edge.mode === 'walk' || modes.includes(edge.mode)));
    const returnSearch = search(edges,destination,cutoff,true);
    const reachable = search(edges,origin,start);
    const direct = reachable.get(destination);
    if (!direct || direct.time > cutoff) return {...result,status:'infeasible',reason:'無法在期限與緩衝內抵達'};
    result.baseline = {depart:start,arrival:direct.time,durationSeconds:(direct.time-start)/second,legs:withWaiting(direct.legs,start)};
    const recommendations = [];
    for (const place of evidence.places) {
        if (preferredPlace && preferredPlace !== place.id && !request.allowAlternatives) continue;
        if (place.openState !== 'confirmed' || (place.outdoor && evidence.rain !== 'dry')) continue;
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
        const slack = (cutoff-back.time)/second;
        recommendations.push({
            id:place.id,station:place.station,title:place.title,openState:place.openState,tags:place.tags,price:place.price,walkMeters:place.walkMeters,
            setting:place.setting,crowd:place.crowd,food:place.food,lowProfile:place.lowProfile,charity:place.charity,safety:place.safety,taskIds:place.taskIds,visitStarts,visitSeconds,capacitySeconds:capacity,leave,leaveBy,
            arrival:back.time,slackSeconds:slack,
            risk:slack < 600 || [...inbound.legs,...back.legs].some(leg=>leg.status==='delayed') ? 'elevated' : 'normal',
            action:visitSeconds < remaining ? 'shorten' : preferredPlace && place.id !== preferredPlace ? 'replace' : 'explore',
            legs:[...withWaiting(inbound.legs,start),...withWaiting([{mode:'visit',from:place.id,to:place.id,depart:visitStarts,arrive:leave}],inbound.time),
                ...withWaiting(back.legs,leave)]
        });
    }
    recommendations.sort((a,b) => Number(b.id===preferredPlace)-Number(a.id===preferredPlace) ||
        Number((evidence.places.find(p=>p.id===b.id)?.tags ?? []).includes(request.preference))-
        Number((evidence.places.find(p=>p.id===a.id)?.tags ?? []).includes(request.preference)) ||
        b.visitSeconds-a.visitSeconds || a.arrival-b.arrival);
    return {...result,status:recommendations.length?'feasible':'direct-only',recommendations,
        reason:recommendations.length?null:'目前沒有符合期限、營業及交通限制的探索'};
}
