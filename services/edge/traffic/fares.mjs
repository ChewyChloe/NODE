// Official fares from TDX, attached to scheduled legs. A fare is only ever copied from the provider;
// anything missing, malformed or ambiguous leaves the leg's fare unknown (null).
import {ProviderFailure} from './tdx-client.mjs';
import {BUS, RAIL, busFilter} from './traffic.mjs';

export const FARE_TTL = 86400; // fare tables change rarely; re-read at most daily
const ADULT = 1;       // FareClass 1: adult
const SINGLE = 1;      // TicketType 1: one-way ticket
const STANDARD = 1;    // THSR CabinClass 1: standard reserved seat

const isPrice = value => Number.isInteger(value) && value >= 0 && value < 10000;

/** Adult one-way prices from a provider Fares list, filtered further by cabin when given. */
export function adultPrices(fares, cabin) {
    if (!Array.isArray(fares)) return [];
    return fares.filter(row => row && row.FareClass === ADULT && row.TicketType === SINGLE &&
        (cabin === undefined || row.CabinClass === cabin) && isPrice(row.Price)).map(row => row.Price);
}

/**
 * TRA: the highest adult one-way fare between two stations across train types, so a budget check
 * never under-counts when the chosen train is a faster, dearer type.
 */
export function traFare(payload, from, to) {
    const rows = payload?.ODFares;
    if (!Array.isArray(rows)) return null;
    // The table prices both ways round the island (順行 and 逆行); passengers pay the shorter one for their train type.
    const byType = new Map();
    for (const row of rows) {
        if ((row?.OriginStationID ?? row?.OriginStation?.StationID) !== from ||
            (row?.DestinationStationID ?? row?.DestinationStation?.StationID) !== to) continue;
        const prices = adultPrices(row.Fares);
        if (prices.length) byType.set(row.TrainType, Math.min(byType.get(row.TrainType) ?? Infinity, Math.max(...prices)));
    }
    return byType.size ? {price: Math.max(...byType.values()), basis: 'TRA 成人單程，依最高車種'} : null;
}

/** THSR: adult one-way standard reserved seat. */
export function thsrFare(payload, from, to) {
    if (!Array.isArray(payload)) return null;
    const prices = payload.filter(row => row?.OriginStationID === from && row?.DestinationStationID === to)
        .flatMap(row => adultPrices(row.Fares, STANDARD));
    const distinct = [...new Set(prices)];
    return distinct.length === 1 ? {price: distinct[0], basis: '高鐵成人單程標準車廂'} : null;
}

/** City bus: free routes cost 0; otherwise the highest adult fare the route lists for any section. */
export function busFare(payload, routeId) {
    if (!Array.isArray(payload)) return null;
    const rows = payload.filter(row => row?.RouteID === routeId);
    if (!rows.length) return null;
    if (rows.every(row => row.IsFreeBus === 1 || row.IsFreeBus === true)) return {price: 0, basis: '免費公車'};
    const prices = rows.flatMap(row => ['SectionFares', 'ODFares', 'StageFares']
        .flatMap(key => Array.isArray(row[key]) ? row[key].flatMap(part => adultPrices(part?.Fares)) : []));
    return prices.length ? {price: Math.max(...prices), basis: '公車成人全票，依最高段次'} : null;
}

const cityRouteId = routeUid => /^[A-Z]{3}(.+)$/.exec(routeUid)?.[1] ?? null;

/**
 * Adds fare, fareBasis and fareCheckedAt to rail and bus legs of a scheduled plan.
 * Returns [plan, report]; a failed lookup only leaves those legs unknown.
 */
export async function applyFares(client, plan, corridor, transfer) {
    if (!plan?.edges?.length) return [plan, {status: 'not-requested'}];
    const nodes = Object.fromEntries(corridor.nodes.map(node => [node.id, node]));
    const lookups = new Map();
    // Only station pairs a trip can ride: the start, the rail end and stations with venues.
    const useful = new Set([plan.coverage?.origin, plan.coverage?.destination, corridor.railTransfer ?? 'zhongli',
        ...(corridor.venues ?? []).map(venue => venue.station)]);
    for (const edge of plan.edges) {
        let key = null;
        if (edge.mode === 'rail' && !(useful.has(edge.from) && useful.has(edge.to))) continue;
        if (edge.mode === 'rail' && edge.provider === 'TDX THSR v2') {
            const [a, b] = [nodes[edge.from]?.thsrId, nodes[edge.to]?.thsrId];
            if (a && b) key = ['thsr', a, b];
        } else if (edge.mode === 'rail') {
            const [a, b] = [nodes[edge.from]?.traId, nodes[edge.to]?.traId];
            if (a && b) key = ['tra', a, b];
        } else if (edge.mode === 'bus') {
            const route = transfer?.routes?.find(row => row.name === edge.providerId);
            const id = route && cityRouteId(route.routeId);
            if (id) key = ['bus', id];
        }
        if (key) lookups.set(JSON.stringify(key), key);
    }
    const found = new Map();
    let failed = 0;
    for (const [text, key] of lookups) {
        const [kind, a, b] = key;
        const path = kind === 'tra' ? `${RAIL}ODFare/${a}/to/${b}?%24format=JSON`
            : kind === 'thsr' ? `/api/basic/v2/Rail/THSR/ODFare/${a}/to/${b}?%24format=JSON`
            : `${BUS}RouteFare/City/Taoyuan?${busFilter(`RouteID eq '${a}'`)}`;
        try {
            const [payload, retrieved] = await client.get(path, FARE_TTL);
            const fare = kind === 'tra' ? traFare(payload, a, b) : kind === 'thsr' ? thsrFare(payload, a, b) : busFare(payload, a);
            if (fare) found.set(text, {...fare, retrieved});
            else failed += 1;
        } catch (error) {
            if (!(error instanceof ProviderFailure)) throw error;
            failed += 1;
        }
    }
    const keyOf = edge => {
        for (const [text, key] of lookups) {
            const [kind, a, b] = key;
            const route = transfer?.routes?.find(row => row.name === edge.providerId);
            if (kind === 'bus' && edge.mode === 'bus' && route && cityRouteId(route.routeId) === a) return text;
            const field = kind === 'thsr' ? 'thsrId' : 'traId';
            if (kind !== 'bus' && edge.mode === 'rail' && (kind === 'thsr') === (edge.provider === 'TDX THSR v2') &&
                nodes[edge.from]?.[field] === a && nodes[edge.to]?.[field] === b) return text;
        }
        return null;
    };
    const edges = plan.edges.map(edge => {
        if (!['rail', 'bus'].includes(edge.mode)) return edge;
        const fare = found.get(keyOf(edge));
        return fare ? {...edge, fare: fare.price, fareBasis: fare.basis, fareCheckedAt: fare.retrieved}
            : {...edge, fare: null};
    });
    return [{...plan, edges}, {status: failed ? (found.size ? 'partial' : 'unavailable') : 'ok',
        pairs: lookups.size, priced: found.size}];
}
