// 首頁用的單站即時狀態：TDX 台鐵車站即時看板摘要 + 該站天氣。
// 只回報觀測到的事實；拿不到或過期就回 unavailable / stale，不猜。
import {ProviderFailure} from './tdx-client.mjs';
import {RAIL} from './traffic.mjs';
import {railStationObservations} from './guardian.mjs';
import {SchemaError, req, sourceEpoch, taipeiParts} from './time.mjs';

const MAX_AGE = 90000;

/** Summarise one station's live board. Returns {status, ...}. */
export async function railStatus(client, stationId, now) {
    let payload;
    let retrieved;
    try {
        [payload, retrieved] = await client.get(RAIL + 'StationLiveBoard/Station/' + stationId, 45);
    } catch (error) {
        if (error instanceof ProviderFailure) return {status: 'unavailable', reason: 'provider'};
        throw error;
    }
    try {
        const at = Math.max(now, retrieved);
        const source = sourceEpoch(req(payload, 'SrcUpdateTime'));
        if (!(at - source >= 0 && at - source < MAX_AGE)) return {status: 'stale', sourceUpdated: source};
        const rows = railStationObservations(payload, stationId, taipeiParts(at).date, at);
        const delayed = rows.filter(row => row.status === 1);
        return {status: 'ok', provider: 'TDX TRA StationLiveBoard', sourceUpdated: source, retrievedAt: retrieved,
            trains: rows.length, delayed: delayed.length, cancelled: rows.filter(row => row.status === 2).length,
            maxDelayMinutes: delayed.reduce((max, row) => Math.max(max, row.delayMinutes), 0)};
    } catch (error) {
        if (error instanceof SchemaError || error instanceof TypeError) return {status: 'unavailable', reason: 'schema'};
        throw error;
    }
}
