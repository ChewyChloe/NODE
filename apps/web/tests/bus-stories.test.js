import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const {stops}=JSON.parse(readFileSync(new URL('../assets/data/ncu-bus-stops.json',import.meta.url)));
test('every stop story says how far it has been checked', ()=>{
    for(const stop of stops.filter(row=>row.story)){
        assert.match(stop.check.on,/^\d{4}-\d\d-\d\d$/,stop.name);
        assert.ok(['partial','pending'].includes(stop.check.status)&&stop.check.note,stop.name);
        assert.ok(stop.sources.length,stop.name);
    }
});
