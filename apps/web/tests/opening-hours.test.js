import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {WEEKDAY_HOLIDAYS} from '../src/core/holidays.js';
import {openingStatus} from '../src/core/opening-hours.js';

const at=text=>Date.parse(text+'+08:00');
const museum={weekly:[[],[[600,990]],[[600,990]],[[480,720],[780,1020]],[[600,990]],[[600,990]],[[600,990]]]};

test('weekly hours follow Taipei weekdays, breaks and holidays', ()=>{
    assert.equal(openingStatus(museum,at('2026-12-21T11:00')).text,'今天休息');
    assert.equal(openingStatus(museum,at('2026-12-22T11:00')).text,'例行開放到 16:30');
    assert.equal(openingStatus(museum,at('2026-12-22T16:30')).text,'今天已過開放時間');
    assert.deepEqual(openingStatus(museum,at('2026-12-24T12:30')),{state:'later',text:'今天 13:00 開放'});
    assert.equal(openingStatus(museum,at('2026-12-25T11:00'),true).state,'holiday');
    assert.equal(openingStatus({hours:'依公告'},at('2026-12-22T11:00')).text,'時間以原文為準');
    assert.equal(openingStatus({},at('2026-12-22T11:00')).state,'unknown');
});

test('the Taoyuan catalog has no duplicates and never presents unknown facts as facts', async ()=>{
    const {places,cityFeed}=JSON.parse(await readFile(new URL('../assets/data/taoyuan-places.json',import.meta.url)));
    assert.equal(new Set(places.map(row=>row.id)).size,places.length);
    assert.equal(new Set(places.map(row=>row.name+row.district)).size,places.length);
    assert.match(cityFeed.license,/開放授權/);
    for(const row of places){
        assert.ok(row.free===undefined||row.free===true&&/免/.test(row.ticket),row.name);
        assert.ok(row.accessible===undefined||row.accessible===true,row.name);
        assert.ok(row.missing.includes('營業時間')===!row.hours,row.name);
        if(row.weekly)assert.ok(row.weekly.length===7&&row.weekly.flat().every(([a,b])=>a<b&&b<=1440),row.name);
    }
});

test('the app and the planner use the same holiday list', async ()=>{
    const source=JSON.parse(await readFile(new URL('../../../services/planning/data/holidays.json',import.meta.url)));
    assert.deepEqual([...WEEKDAY_HOLIDAYS],source.weekdaysOff);
});
