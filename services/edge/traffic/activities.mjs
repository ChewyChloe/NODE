// 桃園市觀光活動：TDX 觀光 OData v2 Tourism/Event（資料源為交通部觀光署）。
// 只轉成 App 既有的活動格式，不補資料；欄位缺漏的列直接略過。
// 2026-12-10 以真實回應核對：{value:[{EventID, EventName, StartDateTime, EndDateTime, PostalAddress{City,Town,StreetAddress}, ...}]}
import {ProviderFailure} from './tdx-client.mjs';
import {taipeiParts} from './time.mjs';

// 日期篩選放在 OData 會讓 TDX 回 500，所以只篩城市，結束日在這裡判斷。
// 依 TDX 官方範例的寫法：$ 不編碼、空格用 %20（$top 上限 500）。
export const ACTIVITY_PATH = '/api/tourism/service/odata/V2/Tourism/Event?$filter=' +
    encodeURIComponent("PostalAddress/City eq '桃園市'") + '&$top=500&$format=JSON';
const SOURCE_URL = 'https://tdx.transportdata.tw/';
const LICENSE = '政府資料開放授權條款第 1 版（TDX 運輸資料流通服務，觀光署供應資料）';
const STATUS = {EventCancelled: 'cancelled', EventPostponed: 'postponed', EventScheduled: 'scheduled'};
const MAX_ROWS = 60;

const text = (value, max = 200) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
const day = value => {
    const ms = Date.parse(value ?? '');
    return Number.isFinite(ms) ? taipeiParts(ms).date : null;
};

/** One TDX event in the App's activity shape, or null when a required field is missing. */
export function normalizeActivity(row) {
    const id = text(row?.EventID, 80);
    const title = text(row?.EventName, 120);
    const start = day(row?.StartDateTime);
    const end = day(row?.EndDateTime);
    if (!id || !title || !start || !end || start > end) return null;
    const postal = row.PostalAddress ?? {};
    const town = text(postal.Town, 20) ?? '';
    const street = text(postal.StreetAddress, 100) ?? '';
    const website = text(row.WebsiteUrl ?? row.WebsiteURL, 500);
    const lat = Number(row.PositionLat), lon = Number(row.PositionLon);
    const located = Number.isFinite(lat) && Number.isFinite(lon) && lat > 21 && lat < 26.5 && lon > 119 && lon < 123;
    const reservation = (Array.isArray(row.ReservationURLs) ? row.ReservationURLs : [])
        .map(entry => text(typeof entry === 'string' ? entry : entry?.URL ?? entry?.Url, 500)).find(url => url?.startsWith('https://')) ?? null;
    const fee = text(row.FeeInfo, 160);
    const organizer = (Array.isArray(row.Organizations) ? row.Organizations : [])
        .map(entry => text(typeof entry === 'string' ? entry : entry?.Name, 60)).find(Boolean) ?? null;
    // Price: the provider's fee text when given, 免費 only when flagged free, otherwise unknown (null).
    return {id: 'tour-' + id.toLowerCase(), title, start, end, status: STATUS[row.EventStatus] ?? 'unknown',
        region: 'taoyuan', venue: street || town || null, sourceAddress: (town + street) || null, placeId: null,
        lat: located ? lat : null, lon: located ? lon : null,
        category: '地方活動', price: fee ?? (String(row.IsAccessibleForFree) === '1' ? '免費' : null),
        reservation, organizer, registrationDeadline: null,
        originalSource: website && website.startsWith('https://') ? website : SOURCE_URL,
        sourceUpdated: text(row.UpdateTime, 40)};
}

/** Returns [status, body]. Only activities that have not ended, soonest first. */
export async function taoyuanActivities(client, now) {
    let payload;
    let retrieved;
    try {
        [payload, retrieved] = await client.get(ACTIVITY_PATH, 1800);
    } catch (error) {
        if (error instanceof ProviderFailure) return [502, {error: 'traffic-unavailable', reason: error.reason}];
        throw error;
    }
    const rows = Array.isArray(payload) ? payload : payload?.value;
    if (!Array.isArray(rows)) return [502, {error: 'traffic-unavailable', reason: 'schema'}];
    const today = taipeiParts(now).date;
    const items = rows.filter(row => row?.PostalAddress?.City === '桃園市').map(normalizeActivity)
        .filter(item => item && item.end >= today)
        .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end)).slice(0, MAX_ROWS);
    return [200, {source: 'TDX 觀光資料・桃園市', sourceURL: SOURCE_URL, license: LICENSE,
        retrievedAt: new Date(Math.max(retrieved, now)).toISOString(), items}];
}
