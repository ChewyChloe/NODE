import test from 'node:test';
import assert from 'node:assert/strict';
import {clearLookups,gapCSV,gapRows,gapStatus,gapSummary,readLookups,recordLookup} from '../src/core/data-gaps.js';

const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),map};};
const now=Date.parse('2026-12-22T10:00:00+08:00');

test('lookups keep only an id and a count, and can be cleared', ()=>{
    const store=memory();
    recordLookup('a',store);recordLookup('a',store);recordLookup('',store);
    assert.equal([...store.map.values()][0],'{"a":2}');
    store.setItem('node.lookups.v1','broken');
    assert.deepEqual(readLookups(store),{});
    recordLookup('b',store);clearLookups(store);
    assert.deepEqual(readLookups(store),{});
});

test('gaps rank by lookups, then by how much is missing', ()=>{
    const places=[{id:'a',name:'甲',missing:['費用']},{id:'b',name:'乙',missing:['費用','電話']},{id:'c',name:'丙',missing:[],cityUpdated:'2026-11-01'},{id:'d',name:'丁'}];
    const rows=gapRows(places,{c:5},now);
    assert.deepEqual(rows.map(row=>row.id),['c','d','b','a']);
    assert.deepEqual(rows[1].missing,['營業時間','費用','無障礙設施']);
    assert.deepEqual(gapSummary(rows).status,{待補:3,待確認:0,已更新:1});
    assert.equal(gapStatus({missing:['分星期時段'],cityUpdated:'2026-11-01'},now),'待確認');
    assert.equal(gapStatus({missing:[],cityUpdated:'2024-01-01'},now),'待確認');
});

test('CSV quotes text and neutralises spreadsheet formulas', ()=>{
    const csv=gapCSV(gapRows([{id:'x',name:'=HYPERLINK("http://x")',missing:[]}],{},now));
    assert.ok(csv.startsWith('\ufeff"優先順序"'));
    assert.ok(csv.includes(`"'=HYPERLINK(""http://x"")"`));
});
