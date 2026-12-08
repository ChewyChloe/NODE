import test from 'node:test';
import assert from 'node:assert/strict';
import {parseICS,addReviewedEvents,reviewImport,calendarWindow,suggestScheduleText} from '../src/core/calendar-import.js';
import {rankExploration} from '../src/core/recommendation.js';
import {lensResult} from '../src/core/lens.js';
import {empty,validateData} from '../src/local/store.js';
import {dayAt,eventsInMonth} from '../src/local/domain.js';
import {remindersFor} from '../src/core/reminders.js';
import {filterActivities} from '../src/core/activity-radar.js';
import {groupIntersection,rankMeetingPoints} from '../src/core/group-plan.js';
import {explorationProfile} from '../src/core/exploration-profile.js';

const ics=(...blocks)=>['BEGIN:VCALENDAR',...blocks.flatMap(lines=>['BEGIN:VEVENT',...lines,'END:VEVENT']),'END:VCALENDAR'].join('\r\n');
test('ICS imports a folded, localized recurring event once and preserves reviewed recurrence exceptions',()=>{
    const common=['UID:x','SUMMARY:工作','LOCATION:中央\r\n 大學','DTSTART:20261202T020000Z','DTEND:20261202T030000Z'];
    const result=parseICS(ics([...common,'RRULE:FREQ=WEEKLY;COUNT=2'],['UID:y','DTSTART;VALUE=DATE:20261202','SUMMARY:全日']));
    assert.equal(result.warnings.length,0);
    assert.equal(result.events[1].allDay,true);
    assert.deepEqual(result.events[0],{title:'工作',location:'中央大學',time:'10:00',endTime:'11:00',date:'2026-12-02',repeat:'weekly',until:'2026-12-09',importKey:'x'});
    const data=empty();
    assert.equal(addReviewedEvents(data,[result.events[0]]),1);
    assert.equal(addReviewedEvents(data,[result.events[0]]),0);
    assert.equal(eventsInMonth(validateData(data).events,'2026-12').length,2);
    const conflicting={...result.events[0],importKey:'z',title:'重疊',time:'10:30'};
    assert.equal(reviewImport(data.events,[conflicting])[0].conflict,true);
    assert.throws(()=>addReviewedEvents(data,[conflicting]),/衝突/);
    assert.equal(addReviewedEvents(data,[conflicting],{allowConflict:true}),1);
    assert.deepEqual(parseICS(ics([...common,'RRULE:FREQ=WEEKLY'],[...common,'RECURRENCE-ID:20261209T020000Z'])).events[0].excludeDates,['2026-12-09']);
});
test('calendar and reminder share scheduled times and do not invent transport time',()=>{
    const data=empty();
    data.profile.early=15;
    data.events.push({id:'e',title:'課',date:'2026-12-02',time:'10:00',endTime:'11:00',location:'中央大學',repeat:'none',until:''});
    data.routes.push({id:'r',origin:'臺北車站',destination:'中央大學',time:'08:00',days:[3]});
    const now=dayAt('2026-12-02','08:30');
    const slot=calendarWindow(data,now);
    assert.equal(slot.freeMinutes,75);assert.equal(slot.commute.id,'r');
    assert.equal(remindersFor(data,{now})[0].at,slot.deadline);
});
test('novelty affects ordering after the feasibility gate; skip is temporary',()=>{
    const result=lensResult({demo:true,depart:600,arrive:792,buffer:5});
    const demo={demo:true,visits:[{origin:'device',kind:'visit',station:'yingge',place:'ceramics'}],favorites:[{place:'ceramics'}]};
    assert.equal(rankExploration(result,{...demo,demo:false}).ranked.length,0);
    assert.equal(rankExploration(result,{...demo,session:{novelty:0}}).ranked[0].id,'ceramics');
    assert.equal(rankExploration(result,{...demo,session:{novelty:100}}).ranked[0].id,'demo-walk');
    assert.equal(rankExploration(result,{...demo,session:{skip:['ceramics']}}).ranked[0].id,'demo-walk');
    assert.equal(rankExploration(result,{...demo,recent:['ceramics'],random:()=>0}).ranked.length,1);
    const unknown=rankExploration(result,{...demo,preferences:{budget:0}}).ranked;
    assert.equal(unknown.length,2,'unknown cost is kept, not treated as within budget');
    assert.ok(unknown.every(row=>row.reasons.some(text=>text.includes('未確認'))));
    const priced={...result,recommendations:result.recommendations.map(row=>({...row,price:30,metrics:{...row.metrics,fare:40}}))};
    assert.equal(rankExploration(priced,{...demo,preferences:{budget:50}}).ranked.length,0,'known cost over budget is excluded');
    assert.equal(rankExploration(priced,{...demo,preferences:{budget:100}}).ranked[0].reasons.at(-1),'約 70 元・車資 40 元＋門票 30 元');
    const now=Date.now();
    assert.equal(rankExploration({...result,source:'live',asOf:now-1000,validUntil:now}, {now}).ranked.length,0);
});
test('activity unknown values, cancelled dates and retired options are not treated as confirmed',()=>{
    const base={start:'2026/12/02',end:'2026/12/02'};
    assert.equal(filterActivities([base,{...base,status:'postponed'}],{},'2026-12-01').length,1);
    assert.equal(filterActivities([base],{price:'免費'},'2026-12-01').length,0);
    assert.equal(filterActivities([base],{},'2026-12-03').length,0);
});
test('group ranking and atlas separate self-reported and demo evidence',()=>{
    const participants=[{id:'a',date:'2026-12-02',start:'10:00',end:'12:00'},{id:'b',date:'2026-12-02',start:'11:00',end:'13:00'}];
    assert.equal(groupIntersection(participants).minutes,60);
    assert.equal(groupIntersection([...participants,{date:'2026-12-02',start:'13:00',end:'14:00'}]),null);
    assert.deepEqual(rankMeetingPoints(participants,[{id:'a',minutes:{a:4,b:22}},{id:'b',minutes:{a:15,b:15}},{id:'c',minutes:{a:0}}]).map(x=>x.id),['b','a']);
    const data=empty();
    data.visits=[{origin:'device',kind:'visit',date:'2026-12-01'},{origin:'demo',kind:'visit',date:'2026-12-01'}];
    assert.deepEqual(explorationProfile(data).map(r=>r.level),['alight']);
});

test('OCR text generates only an unselected single dated draft',()=>{
    const input='活動：地方展覽\n地點：陶博館\n2026年12月3日 10:00–11:30';
    const draft=suggestScheduleText(input);
    assert.equal(draft.date,'2026-12-03');assert.equal(draft.endTime,'11:30');
    assert.equal(draft.location,'陶博館');assert.equal(draft.selected,false);
    assert.equal(suggestScheduleText(input+'\n2026/12/04'),null);
});

test('budget and walking use whole-trip totals; any missing piece is unknown',async()=>{
    const {tripTotals}=await import('../src/core/recommendation.js');
    assert.deepEqual(tripTotals({price:100,metrics:{fare:62,walkMeters:840}}),{cost:162,walk:840});
    assert.deepEqual(tripTotals({price:undefined,metrics:{fare:62,walkMeters:null}}),{cost:null,walk:null});
    assert.deepEqual(tripTotals({price:0,metrics:{fare:null,walkMeters:0}}),{cost:null,walk:0});
});
