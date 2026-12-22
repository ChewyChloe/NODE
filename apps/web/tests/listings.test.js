import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const read=async name=>JSON.parse(await readFile(new URL('../assets/data/'+name,import.meta.url)));

test('official listings carry their source and never claim opening hours',async()=>{
    const {license,...lists}=await read('taoyuan-listings.json');
    assert.match(license,/政府資料開放授權/);
    const districts=Object.keys((await read('taoyuan-places.json')).districts);
    for(const key of ['food','parks','playgrounds']){
        const list=lists[key];
        assert.match(list.sourceURL,/^https:\/\/data\.gov\.tw\/dataset\/\d+$/);
        assert.match(list.updated,/^\d{4}-\d\d-\d\d$/);
        assert.equal(new Set(list.items.map(item=>item.name)).size,list.items.length);
        for(const item of list.items){
            assert.ok(item.address||item.map,item.name);
            assert.ok(districts.includes(item.district),item.name);
            assert.ok(!item.map||item.map.startsWith('https://'),item.name);
            assert.equal(item.hours,undefined);
            assert.doesNotMatch(item.name+(item.address??''),/[?？\uFFFD]/);
        }
    }
});

test('station traffic covers every corridor station and says which days it describes',async()=>{
    const traffic=await read('station-traffic.json'),{rail}=await read('local-places.json');
    assert.deepEqual(Object.keys(traffic.stations).sort(),rail.map(station=>station.id).sort());
    assert.ok(traffic.from<traffic.until);
});
