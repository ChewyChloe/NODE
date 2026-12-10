// 桃園市觀光活動：TDX 觀光資料 v2 Tourism/Activity/Taoyuan。
// 只轉成 App 既有的活動格式，不補資料；欄位缺漏的列直接略過。
import {ProviderFailure} from './tdx-client.mjs';
import {taipeiParts} from './time.mjs';

export const ACTIVITY_PATH = '/api/basic/v2/Tourism/Activity/Taoyuan?%24top=500&%24format=JSON';
const SOURCE_URL = 'https://tdx.transportdata.tw/';
const LICENSE = '政府資料開放授權條款第 1 版（TDX 運輸資料流通服務，觀光署供應資料）';
const MAX_ROWS = 60;

const text = (value, max = 200) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
const day = value => {
    const ms = Date.parse(value ?? '');
    return Number.isFinite(ms) ? taipeiParts(ms).date : null;
};

/** One TDX activity row in the App's activity shape, or null when a required field is missing. */
export function normalizeActivity(row) {
    const id = text(row?.ActivityID ?? row?.ID, 80);
    const title = text(row?.ActivityName ?? row?.Name, 120);
    const start = day(row?.StartTime);
    const end = day(row?.EndTime);
    if (!id || !title || !start || !end || start > end) return null;
    const website = text(row.WebsiteUrl, 500);
    const charge = text(row.Charge, 80);
    return {id: 'tdx-' + id.toLowerCase(), title, start, end, status: 'scheduled', region: 'taoyuan',
        venue: text(row.Location, 80) ?? text(row.Address, 80), sourceAddress: text(row.Address, 120),
        category: text(row.Class1, 20) ?? '地方活動', organizer: text(row.Organizer, 80),
        price: charge && /免費/.test(charge) ? '免費' : null,
        originalSource: website && website.startsWith('https://') ? website : SOURCE_URL,
        sourceUpdated: text(row.UpdateTime ?? row.SrcUpdateTime, 40)};
}

/** Returns [status, body]. Only activities that have not ended, soonest first. */
export async function taoyuanActivities(client, now) {
    let rows;
    let retrieved;
    try {
        [rows, retrieved] = await client.get(ACTIVITY_PATH, 1800);
    } catch (error) {
        if (error instanceof ProviderFailure) return [502, {error: 'traffic-unavailable', reason: error.reason}];
        throw error;
    }
    if (!Array.isArray(rows)) return [502, {error: 'traffic-unavailable', reason: 'schema'}];
    const today = taipeiParts(now).date;
    const items = rows.map(normalizeActivity).filter(item => item && item.end >= today)
        .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end)).slice(0, MAX_ROWS);
    return [200, {source: 'TDX 觀光資料・桃園市', sourceURL: SOURCE_URL, license: LICENSE,
        retrievedAt: new Date(Math.max(retrieved, now)).toISOString(), items}];
}
