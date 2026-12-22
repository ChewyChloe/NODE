// Fixed blood donation sites from the Taoyuan City open data platform (data.gov.tw 76742, Open Government Data License v1).
// Rows are passed on as published. Mobile sessions are not in any open data set and are not copied from the foundation's site.
export const DONATION_PATH = '/api/donation-sites';
const SOURCE = 'https://opendata.tycg.gov.tw/api/dataset/8ace9245-d02f-42f4-90cf-b3dea948c1e4/resource/0d2aff6f-0ebb-4834-ae90-50a87ed90f12/download';
const COLUMNS = ['固定捐血點名稱', '地址', '電話', '作業時間'];
const KEEP = 6 * 3600000;
const RETRY = 300000;

function cells(text) {
    const rows = [[]];
    for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)) {
        rows.at(-1).push((quoted?.replaceAll('""', '"') ?? plain).trim());
        if (end === '') break;
        if (end !== ',') rows.push([]);
    }
    return rows.filter(row => row.some(Boolean));
}
/** Refuses the whole file when it no longer looks like the published list, so the app keeps its checked copy. */
export function parseSites(bytes) {
    let text;
    try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes); } catch { text = new TextDecoder('big5', {fatal: true}).decode(bytes); }
    const [head, ...rows] = cells(text);
    const at = COLUMNS.map(name => head?.indexOf(name) ?? -1);
    if (at.includes(-1) || !rows.length || rows.length > 40) throw new Error('donation columns');
    return rows.map(row => {
        const [name, address, phone, hours] = at.map(index => row[index] ?? '');
        if (!name || name.length > 40 || !address.startsWith('桃園市') || address.length > 120 || !/^0[\d-]{7,12}$/.test(phone) || hours.length > 80) throw new Error('donation row');
        return {name, address, phone, hours};
    });
}

let memo = null;
export async function donationResponse(request, fetcher = fetch, now = Date.now) {
    if (request.method !== 'GET') return [405, {error: 'method'}];
    if (!memo || now() >= memo.until) {
        try {
            const response = await fetcher(SOURCE, {signal: AbortSignal.timeout(8000)});
            if (!response.ok) throw new Error('donation ' + response.status);
            const bytes = await response.arrayBuffer();
            if (bytes.byteLength > 100_000) throw new Error('donation size');
            memo = {until: now() + KEEP, body: {status: 'ok', retrievedAt: now(), sites: parseSites(bytes)}};
        } catch (error) {
            console.error('donation sites failed', error?.message);
            memo = {until: now() + RETRY, body: {status: 'unavailable'}};
        }
    }
    return [200, memo.body];
}
export const forgetDonation = () => { memo = null; };
