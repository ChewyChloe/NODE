import test from 'node:test';
import assert from 'node:assert/strict';
import {lensResult,timeBudget} from '../src/core/lens.js';
import {cityObjects} from '../src/core/heritage.js';
import {dispatchTool} from '../src/core/tools.js';
import {empty,validateData} from '../src/local/store.js';
import {eligibleActivities} from '../src/local/sources.js';

test('Time Lens preserves unknown evidence and distributes the demonstration time budget',()=>{
    const demo={demo:true,depart:600,arrive:780,buffer:5};
    assert.equal(lensResult({...demo,demo:false},null).status,'unknown');
    const result=lensResult(demo);
    assert.equal(result.source,'fixture');
    assert.equal(result.recommendations.length,2);
    const budget=timeBudget(result.recommendations[0].legs,demo.buffer,result.arriveBy);
    assert.equal(Object.values(budget).reduce((sum,n)=>sum+n,0),180);
    assert.equal(lensResult({...demo,arrive:700}).status,'direct-only');
    assert.equal(lensResult({...demo,arrive:600}).status,'infeasible');
});

test('rules tools reject private reads and require confirmation before writes',()=>{
    const data=empty();
    const env={data,change: fn=>{fn(data);return true;}};
    assert.throws(()=>dispatchTool({name:'itinerary'},env),/允許/);
    assert.throws(()=>dispatchTool({name:'buffer',value:99},env),/選擇/);
    const call={name:'buffer',value:15};
    assert.deepEqual(dispatchTool(call,env),{confirm:true});
    assert.equal(data.profile.buffer,5);
    dispatchTool(call,env,true);
    assert.equal(data.profile.buffer,15);
});

test('city unlock uses device records only and a photo can keep source metadata in local storage',()=>{
    const data=empty();
    const checkIn={date:'2026-12-01',station:'yingge',place:'',kind:'visit',at:'2026-12-01T02:00:00Z'};
    data.demoVisits.push({id:'demo',origin:'demo',...checkIn});
    assert.equal(cityObjects(data)[0].unlocked,false);
    data.visits.push({id:'device',origin:'device',...checkIn});
    assert.equal(cityObjects(data)[0].unlocked,true);
    const photo={id:'photo',date:checkIn.date,station:'yingge',place:'',type:'車站',text:'',photo:'data:image/jpeg;base64,AABB',photoSource:'upload',photoTime:checkIn.at};
    data.entries.push(photo);
    assert.equal(validateData(data).entries[0].photoSource,'upload');
    photo.photoSource='unexpected';
    assert.throws(()=>validateData(data));
});

test('public activities skip stale snapshots, cancelled events and ended events',()=>{
    const feed={retrievedAt:'2026-12-01T02:00:00Z',items:[
        {title:'kept',start:'2026/12/01',end:'2026/12/31'},
        {title:'cancelled',start:'2026/12/01',end:'2026/12/31',status:'cancelled'},
        {title:'old',start:'2026/11/01',end:'2026/11/30'}
    ]};
    assert.deepEqual(eligibleActivities(feed,'2026-12-02').map(x=>x.title),['kept']);
    assert.deepEqual(eligibleActivities(feed,'2026-12-10'),[]);
});
