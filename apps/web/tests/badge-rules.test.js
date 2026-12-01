import test from 'node:test';
import assert from 'node:assert/strict';
import {badgeProgress,claimBadge} from '../src/core/badge-rules.js';
import {empty,validateData} from '../src/local/store.js';

const day='2026-12-01';
const sample=(id,station,origin='device',place='',kind='visit',date=day)=>({id,station,origin,place,kind,date,at:date+'T02:00:00Z'});
test('badge rules use distinct stations, ignore demo records and keep idempotent claims',()=>{
    const data=empty();
    data.demoVisits.push(sample('demo','taipei','demo'));
    assert.equal(badgeProgress(data,'C02',day).status,'LOCKED');
    data.visits.push(sample('1','yingge'),sample('2','yingge'),sample('3','taipei','device','','visit','2026-11-30'));
    assert.equal(badgeProgress(data,'B02',day).count,2);
    assert.equal(badgeProgress(data,'B09',day).count,2);
    assert.equal(badgeProgress(data,'A12',day).status,'HIDDEN');
    assert.equal(claimBadge(data,'B02',day),true);
    assert.equal(claimBadge(validateData(data),'B02',day),false);
    assert.equal(badgeProgress(data,'B02',day).earnedOn,day);
    assert.equal(data.badgeClaims.length,1);
});
test('date window, verified places, route, task and photos use existing evidence',()=>{
    const data=empty();
    data.visits.push(sample('1','taipei','device','','visit','2026-10-31'),
        sample('2','yingge','manual','ceramics','exhibition'),sample('3','yingge','manual','yingge-walk','walk'));
    assert.equal(badgeProgress(data,'C12',day).status,'LIMITED');
    assert.equal(badgeProgress(data,'A05',day).status,'UNCLAIMED');
    assert.equal(badgeProgress(data,'A11',day).status,'UNCLAIMED');
    assert.equal(badgeProgress(data,'A08',day).status,'LOCKED');
    data.visits.push(sample('4','yingge','device','ceramics'));
    assert.equal(badgeProgress(data,'B03',day).status,'IN_PROGRESS');
    data.entries.push({id:'photo',station:'yingge',place:'ceramics',date:day,type:'展覽',photo:'data:image/png;base64,AABB',text:''});
    assert.equal(badgeProgress(data,'B03',day).status,'UNCLAIMED');
    assert.equal(badgeProgress(data,'B12',day).status,'UNCONFIGURED');
});
