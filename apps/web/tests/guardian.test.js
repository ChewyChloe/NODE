import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planTrip} from '../src/planning/engine.js';
import {journeyDecision,journeyReminders} from '../src/planning/guardian.js';
import {eventFingerprint} from '../src/planning/journey.js';
import {sampleScenario} from '../src/planning/scenario.js';
import {impossibleMove,newVisit,stations} from '../src/local/domain.js';

// Uses the labelled sample timetable (replay: true); no real service is described here.
const day='2026-11-30',at=time=>Date.parse(`${day}T${time}:00+08:00`);
const request={origin:'taipei',destination:'ncu',departAt:at('10:00'),modes:['rail','bus'],maxWalkMeters:null,maxFare:null};
const event={date:day,time:'13:00',location:'國立中央大學',repeat:'none',until:''};
const evidence=(change=()=>{})=>{const graph=sampleScenario(day);graph.asOf=at('09:00');graph.validUntil=at('14:00');change(graph);return graph;};
const option=planTrip({...request,now:at('10:00'),arriveBy:at('13:00'),bufferSeconds:300,preferredPlace:'ceramics'},evidence()).recommendations[0];
const journey={id:'j',status:'waiting',origin:'taipei',destination:'ncu',depart:at('10:00'),deadline:at('13:00'),buffer:5,
    placeId:'ceramics',leaveBy:option.leaveBy,legs:option.legs,eventId:'e',eventVersion:eventFingerprint(event),source:'scheduled'};
const decide=(extra={})=>journeyDecision({journey,request,evidence:evidence(),now:at('10:00'),event,replay:true,...extra});

test('unchanged traffic keeps the plan and still offers alternatives',()=>{
    const result=decide();
    assert.ok(['ready','buffer'].includes(result.status),result.status+result.reason);
    assert.ok(result.options.length>1);
});
test('offline, missing and expired evidence never look safe',()=>{
    assert.equal(decide({online:false}).status,'offline');
    for(const graph of [null,evidence(g=>{g.validUntil=at('10:00');}),evidence(g=>{g.asOf=at('10:01');})])
        assert.equal(decide({evidence:graph}).status,'unknown');
    assert.equal(decide({replay:false}).status,'unknown','sample data is refused for a real journey');
});
test('an edited calendar event, a closed place and rain each ask for a new plan',()=>{
    assert.equal(decide({event:{...event,time:'12:00'}}).status,'replan');
    assert.equal(decide({event:null}).status,'replan','a deleted event');
    for(const reason of [{placeClosed:true},{weatherHold:true}]){
        const result=decide(reason);
        assert.equal(result.status,'replan');
        assert.ok(result.options.every(row=>row.option.id!=='ceramics'));
    }
});
test('a cancelled only train, no service left or a passed deadline reports being late',()=>{
    const first=journey.legs.find(leg=>leg.mode==='rail');
    for(const keep of [edge=>edge.id!==first.id,edge=>edge.mode==='walk'])
        assert.equal(decide({evidence:evidence(g=>{g.edges=g.edges.filter(keep);})}).status,'late');
    const later=evidence(g=>{for(const edge of g.edges)if(edge.id===first.id){edge.depart+=5*60000;edge.arrive+=5*60000;}});
    assert.equal(decide({evidence:later}).status,'replan','a five minute delay changes the plan');
    assert.equal(decide({now:at('13:00')}).status,'late');
});
test('time to leave: a warning five minutes before, then a new plan, with one reminder each',()=>{
    const legs=journey.legs.slice(0,4).map(leg=>leg.mode==='visit'?{...leg,arrive:journey.leaveBy}:leg);
    const exploring={...journey,legs,status:'exploring'},here={...request,origin:'ceramics'};
    const near=journey.leaveBy-4*60000;
    const soon=decide({journey:exploring,request:here,now:near});
    assert.equal(soon.status,'leave');
    const alerts=journeyReminders(exploring,soon,{now:near});
    assert.equal(alerts[0].type,'leave');
    assert.equal(journeyReminders(exploring,soon,{now:near+1000})[0].id,alerts[0].id,'same reminder id, so it shows once');
    assert.equal(decide({journey:exploring,request:here,now:journey.leaveBy}).status,'replan');
    assert.match(decide({journey:{...journey,status:'exploring'},request:here,now:at('11:40')}).reason,/停留時間已到/);
});
test('a check-in that would need more than high-speed rail is refused',()=>{
    const id=name=>stations.find(row=>row.name.startsWith(name)).id;
    const now=at('10:00'),visits=[newVisit(id('桃園'),'device',now)];
    assert.equal(impossibleMove(visits,id('中壢'),now+30000),true);
    assert.equal(impossibleMove(visits,id('中壢'),now+15*60000),false);
    assert.equal(impossibleMove(visits,id('桃園'),now+1000),false);
    assert.equal(impossibleMove([{...visits[0],origin:'manual'}],id('中壢'),now+1000),false);
});
