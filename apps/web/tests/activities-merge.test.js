import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeActivityFeeds} from '../src/repository.js';

test('Taoyuan activities come first; New Taipei ones stay, after them', ()=>{
    const snapshot={source:'觀光署',sourceURL:'https://data.gov.tw/dataset/7778',retrievedAt:'2026-12-03T22:35:03+08:00',items:[
        {id:'tour-event_382000000a_003888',title:'陶藝雙年展',start:'2026-07-30',end:'2026-12-27'},
        {id:'tour-event_376430000a_007145',title:'中原文創展',start:'2026-12-01',end:'2026-12-20'}]};
    const live={source:'TDX',sourceURL:'https://tdx.transportdata.tw/',retrievedAt:'2026-12-10T10:00:00+08:00',items:[
        {id:'tdx-c2_1',title:'閱讀節',start:'2026-12-12',end:'2026-12-12',region:'taoyuan'},
        {id:'tdx-c2_2',title:'中原文創展',start:'2026-12-01',end:'2026-12-20',region:'taoyuan'}]};
    const merged=mergeActivityFeeds([live,snapshot]);
    assert.deepEqual(merged.items.map(item=>item.id),['tdx-c2_1','tdx-c2_2','tour-event_382000000a_003888']);
    assert.equal(merged.retrievedAt,live.retrievedAt);
    assert.equal(merged.items[2].sourceURL,snapshot.sourceURL);
});

test('activity distance names the nearest NODE station and stays null without coordinates', async () => {
    const {nearestStationText} = await import('../src/core/activity-radar.js');
    assert.match(nearestStationText({lat:24.9533,lon:121.2262}),/^中壢車站直線約 \d+ 公尺$/);
    assert.equal(nearestStationText({lat:null,lon:null}),null);
});
