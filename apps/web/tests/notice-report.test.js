import test from 'node:test';
import assert from 'node:assert/strict';
import {advisoryFor,REPORT_TYPE} from '../src/core/place-intelligence.js';
import {reportRecord} from '../src/core/notice-report.js';
import {empty,validateData} from '../src/local/store.js';

const target={id:'ceramics',name:'鶯歌陶瓷博物館',kind:'place'};
const base={id:'r1',target,status:'臨時公休',from:'2026-12-25',through:'2026-12-26',today:'2026-12-23'};
test('a report without a web source blocks the place on its days only',()=>{
    const row=reportRecord(base);
    assert.equal(row.type,REPORT_TYPE);
    const on=day=>advisoryFor([row],{id:'ceramics',day}).status;
    assert.deepEqual(['2026-12-24','2026-12-25','2026-12-26','2026-12-27'].map(on),['unknown','hold','hold','expired']);
    assert.equal(advisoryFor([row],{id:'other',day:'2026-12-25'}).blocks,false);
});
test('the copied wording does not change what was reported',()=>{
    const row=reportRecord({...base,text:'12/25、12/26 店休，12/27 照常營業'});
    assert.equal(advisoryFor([row],{id:'ceramics',day:'2026-12-25'}).status,'hold');
});
test('an older note without a source still has no effect',()=>{
    const old={...reportRecord(base),type:'商家公告'};
    assert.equal(advisoryFor([old],{id:'ceramics',day:'2026-12-25'}).blocks,false);
});
test('bad dates are refused, and a report is a valid stored record',()=>{
    assert.throws(()=>reportRecord({...base,through:'2026-12-24'}),/結束日期/);
    assert.throws(()=>reportRecord({...base,from:'2026-12-01',through:'2026-12-02'}),/已經過了/);
    assert.throws(()=>reportRecord({...base,status:'隨便'}),/狀況/);
    const activity=reportRecord({...base,target:{id:'a1',name:'市集',kind:'activity'},status:'取消'});
    assert.equal(advisoryFor([activity],{id:'a1',kind:'activity',day:'2026-12-25'}).status,'hold');
    const data=empty();data.announcementDrafts.push(reportRecord(base),{...activity,id:'r2'});
    assert.doesNotThrow(()=>validateData(data));
});
