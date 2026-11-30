export const bookmarkKey = 'node.web.bookmarks.v1';

export function validateCatalog(catalog) {
    const { stations, stationInfo, cards, snapshot } = catalog;
    if (!Array.isArray(stations) || !stations.length || !Array.isArray(stationInfo) ||
        stations.length !== stationInfo.length || new Set(stations).size !== stations.length ||
        [...stations, ...stationInfo].some(value => typeof value !== 'string' || !value.trim()) ||
        !Array.isArray(cards) || cards.some(card => !Array.isArray(card) || card.length !== 5 ||
            card.some(value => typeof value !== 'string')) || snapshot?.source !== 'fixture') {
        throw new Error('無法讀取示意資料');
    }
    for (const progress of [snapshot.progress, snapshot.task]) {
        if (!Number.isInteger(progress?.current) || !Number.isInteger(progress?.total) ||
            progress.total < 1 || progress.current < 0 || progress.current > progress.total) {
            throw new Error('進度格式錯誤');
        }
    }
    return catalog;
}

export function readBookmarks(storage, count) {
    try {
        const values = JSON.parse(storage.getItem(bookmarkKey) ?? '[]');
        return new Set(Array.isArray(values) ? values.filter(id => Number.isInteger(id) && id >= 0 && id < count) : []);
    } catch {
        return new Set();
    }
}

export function writeBookmarks(storage, saved) {
    try {
        storage.setItem(bookmarkKey, JSON.stringify([...saved]));
        return true;
    } catch {
        return false;
    }
}

export function searchCatalog(catalog, query) {
    const term = query.trim().toLocaleLowerCase('zh-Hant');
    if (!term) return [];
    const has = (...text) => text.join(' ').toLocaleLowerCase('zh-Hant').includes(term);
    return [
        ...catalog.stations.flatMap((title, id) => has(title, catalog.stationInfo[id]) ? [{kind:'station',id,title}] : []),
        ...catalog.cards.flatMap(([title,,category,,description], id) => has(title,category,description) ? [{kind:'card',id,title}] : [])
    ];
}
