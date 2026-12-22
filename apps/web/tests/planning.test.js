import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planTrip} from '../src/planning/engine.js';
import {sampleScenario} from '../src/planning/scenario.js';

const day='2026-11-30';
const at = time => Date.parse(`${day}T${time}:00+08:00`);
const request = {
    origin:'taipei',destination:'ncu',departAt:at('10:00'),now:at('10:00'),
    arriveBy:at('13:00'),bufferSeconds:300,modes:['rail','bus'],preferredPlace:'ceramics'
};
const fixture=()=>sampleScenario(day);
const plan=(changes={},source=fixture())=>planTrip({...request,...changes},source);

test('10:00 臺北至中央大學，13:00 前，含緩衝與完整段落',()=>{
    const result=plan();
    assert.equal(result.source,'fixture');
    assert.equal(result.status,'feasible');
    assert.equal(result.baseline.arrival,at('11:35'));
    const candidate=result.recommendations[0];
    assert.equal(candidate.leaveBy,at('12:05'));
    assert.equal(candidate.arrival,at('12:54'));
    assert.ok(candidate.arrival+300000<=request.arriveBy);
    assert.deepEqual([...new Set(candidate.legs.map(leg=>leg.mode))],['wait','rail','walk','visit','bus']);
});
test('最晚出發時間：照這個時間出發仍能在期限與緩衝內抵達',()=>{
    const result=plan();
    assert.ok(result.latestDepart>=request.now);
    const later=plan({departAt:result.latestDepart,now:result.latestDepart});
    assert.notEqual(later.status,'infeasible');
    assert.ok(later.baseline.arrival+300000<=request.arriveBy);
    assert.equal(plan({departAt:result.latestDepart+60000,now:result.latestDepart+60000}).status,'infeasible');
});
test('只夠通勤，沒有探索推薦',()=>{
    assert.equal(plan({arriveBy:at('11:40')}).status,'direct-only');
    assert.equal(plan({arriveBy:at('11:39')}).status,'infeasible');
});
test('指定鶯歌，留下往返步行；未核實的別站不替換',()=>{
    const candidate=plan().recommendations[0];
    assert.equal(candidate.station,'yingge');
    assert.equal(candidate.legs.filter(leg=>leg.mode==='walk').length,2);
    assert.equal(plan({preferredPlace:'other'}).recommendations.length,0);
});
test('列車延誤重算轉乘，超過期限的不會通過',()=>{
    const data=fixture();
    const leg=data.edges.find(x=>x.id==='demo-rail-3');
    leg.arrive=at('12:38');leg.status='delayed';
    const candidate=plan({},data).recommendations[0];
    assert.ok(candidate.arrival<=at('12:55'));
    assert.equal(candidate.risk,'elevated');
    assert.ok(candidate.legs.some(x=>x.id==='demo-rail-3'&&x.status==='delayed'));
});
test('錯過原定列車，跳過已出發班次',()=>{
    const data=fixture();
    data.edges.push({id:'later',from:'taipei',to:'yingge',mode:'rail',depart:at('10:31'),arrive:at('11:01'),status:'on-time'});
    const result=plan({now:at('10:13')},data);
    assert.equal(result.baseline.legs.find(x=>x.mode==='rail').id,'later');
    assert.ok(result.baseline.arrival<=at('12:55'));
});
test('推薦地點停業，直接前往',()=>{
    const data=fixture();data.places[0].openState='closed';
    assert.equal(plan({},data).status,'direct-only');
});
test('缺漏、外部 API 失敗及過期，不顯示 ETA',()=>{
    for(const data of [null,{...fixture(),complete:false},{...fixture(),validUntil:request.now}]){
        const result=plan({},data);
        assert.equal(result.status,'unknown');
        assert.equal(result.baseline,null);
    }
});
test('停留超過剩餘可行時間：縮短或直接前往，錯過最後班次則不可行',()=>{
    const current={origin:'ceramics',activePlace:'ceramics',remainingVisitSeconds:2700};
    assert.equal(plan({...current,now:at('11:22')}).recommendations[0].action,'shorten');
    assert.equal(plan({...current,now:at('12:05')}).status,'direct-only');
    assert.equal(plan({...current,now:at('12:14')}).status,'infeasible');
});
test('公車取消與下雨的戶外候選',()=>{
    const data=fixture();
    data.edges.find(x=>x.id==='demo-bus-2').status='cancelled';
    data.places[0].outdoor=true;data.rain='rain';
    const result=plan({},data);
    assert.equal(result.status,'direct-only');
    assert.ok(!result.baseline.legs.some(x=>x.id==='demo-bus-2'));
});
test('跨城市路廊 ID 可由資料替換，延誤繼承更新',()=>{
    const data=fixture();
    const alias = id=>'other-'+id;
    data.edges=data.edges.map(x=>({...x,from:alias(x.from),to:alias(x.to)}));
    data.places=data.places.map(x=>({...x,id:alias(x.id),station:alias(x.station)}));
    assert.equal(plan({origin:alias('taipei'),destination:alias('ncu'),preferredPlace:alias('ceramics')},data).status,'feasible');
});

test('閉館後可替換具備完整證據的景點，保留原本偏好但不強推',()=>{
    const data=fixture();
    data.places[0].openState='closed';
    data.places.push({...data.places[0],id:'other-museum',title:'另一館（示意）',openState:'confirmed'});
    data.edges.push({from:'yingge',to:'other-museum',mode:'walk',seconds:480},
        {from:'other-museum',to:'yingge',mode:'walk',seconds:480});
    assert.equal(plan({},data).status,'direct-only');
    const next=plan({allowAlternatives:true},data).recommendations[0];
    assert.equal(next.action,'replace');
    assert.equal(next.id,'other-museum');
});

test('static corridor list matches the planning service corridors', async () => {
    const {readFile} = await import('node:fs/promises');
    const service = JSON.parse(await readFile(new URL('../../../services/planning/data/corridors.json', import.meta.url)));
    const copy = JSON.parse(await readFile(new URL('../assets/data/corridors.json', import.meta.url)));
    for (const [key, corridor] of Object.entries(service))
        for (const name of ['name','nodes','defaults','venues'])
            assert.deepEqual(copy[key][name], corridor[name], key + '.' + name);
    assert.deepEqual(Object.keys(copy), Object.keys(service));
});

test('every venue the planner can use offers its stay length on the place sheet', async () => {
    const {readFile} = await import('node:fs/promises');
    const {PLANNABLE} = await import('../src/core/local-places.js');
    const corridors = JSON.parse(await readFile(new URL('../assets/data/corridors.json', import.meta.url)));
    const venues = Object.values(corridors).flatMap(corridor => corridor.venues.map(venue => venue.id));
    assert.deepEqual([...PLANNABLE].sort(), [...new Set(venues)].sort());
});
