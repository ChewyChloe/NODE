import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validatePlaceData,surroundingPlaces} from '../src/core/local-places.js';
import {project} from '../src/core/place-map.js';
import {chooseGuideLength,guideText} from '../src/core/guide-content.js';
import {eventBounds,parseICS,addReviewedEvents,timetableDrafts} from '../src/core/calendar-import.js';
import {eventsInMonth,dayAt} from '../src/local/domain.js';
import {explorationStats} from '../src/core/exploration-stats.js';
import {empty,validateData} from '../src/local/store.js';
import {lensResult} from '../src/core/lens.js';

const dataset=JSON.parse(readFileSync(new URL('../assets/data/local-places.json',import.meta.url)));
test('real points and source route keep correct station order, provenance and unknowns',()=>{
    const data=validatePlaceData(dataset);
    assert.deepEqual(data.rail.map(row=>row.order),Array.from({length:11},(_,i)=>i+1));
    assert.equal(data.rail.at(-1).id,'zhongli');
    assert.equal(data.coverage.fares,'unknown');
    assert.ok(data.bikes.every(item=>!Object.hasOwn(item,'available_rent_bikes')));
    assert.equal(surroundingPlaces(data,'yingge',{walk:1000})[0].walking.meters,856);
    const nearTaipei=surroundingPlaces(data,'taipei',{walk:1000});
    assert.ok(nearTaipei.length>0&&nearTaipei.every(row=>row.walking.meters<=1000));
    assert.ok(data.places.every(row=>data.walks.some(w=>w.from===row.station&&w.to===row.id)),'every place has a checked walk from its station');
    assert.equal(surroundingPlaces(data,'yingge',{free:true}).length,0);
    assert.ok(project(data.rail[0],11).x>project(data.rail.at(-1),11).x);
    assert.throws(()=>validatePlaceData({...data,walks:[{...data.walks[0],geometry:{coordinates:[]}}]}),/步行/);
});
test('guide tiers respect the user supplied time and retain a text-only depth option',()=>{
    assert.equal(chooseGuideLength(15),null);
    assert.equal(chooseGuideLength(76),60);
    assert.equal(chooseGuideLength(null,180),180);
    assert.ok(guideText(dataset.rail[0],dataset.places[0],180).length>guideText(dataset.rail[0],dataset.places[0],30).length);
    assert.equal(lensResult({demo:true,depart:600,arrive:780,buffer:5,minimumStaySeconds:5400}).recommendations.length,0);
});
test('ICS handles UTC-to-local midnight, IANA timezone, exclusions, cancellation and explicit update',()=>{
    const fields=[
        'BEGIN:VCALENDAR','BEGIN:VEVENT','UID:s','SUMMARY:夜間',
        'DTSTART;TZID=Asia/Tokyo:20261202T235000','DTEND;TZID=Asia/Tokyo:20261203T031000',
        'END:VEVENT','BEGIN:VEVENT','UID:w','SUMMARY:週課','DTSTART:20261202T130000',
        'DTEND:20261202T140000','RRULE:FREQ=WEEKLY;COUNT=3','EXDATE:20261209T130000','END:VEVENT',
        'BEGIN:VEVENT','UID:a','SUMMARY:全天','DTSTART;VALUE=DATE:20261220','END:VEVENT',
        'BEGIN:VEVENT','UID:c','SUMMARY:取消','STATUS:CANCELLED','END:VEVENT','END:VCALENDAR'
    ].join('\r\n');
    const parsed=parseICS(fields);
    assert.equal(parsed.warnings.length,1);
    assert.equal(parsed.events[0].endDate,'2026-12-03');
    assert.equal(eventBounds(parsed.events[0]).end,dayAt('2026-12-03','02:10'));
    assert.equal(parsed.events[2].allDay,true);
    const data=empty();
    assert.equal(addReviewedEvents(data,parsed.events),3);
    assert.equal(eventsInMonth(validateData(data).events,'2026-12').filter(row=>row.title==='週課').length,2);
    const amended={...parsed.events[1],title:'已改期',time:'14:00',endTime:'15:00'};
    assert.equal(addReviewedEvents(data,[amended]),0);
    assert.equal(addReviewedEvents(data,[amended],{applyUpdates:true}),1);
    assert.equal(data.events.length,3);
    assert.equal(data.events[1].title,'已改期');
    assert.equal(parseICS(fields.replace('Asia/Tokyo','America/New_York').replace('20261202T235000','20261101T013000')).warnings.length,2);
    assert.equal(timetableDrafts('週三 09:00–11:00 課程｜教室','2026-11-30')[0].date,'2026-12-02');
    const periods=timetableDrafts('週一 5-7 課程甲｜A1-001\n週三 3,4 課程乙\n週五 2-3,6 課程丙｜B2\n週二 9 未核對節次',
        '2026-12-09',{school:'ncu',until:'2026-12-25'});
    assert.deepEqual(periods.map(row=>[row.date,row.time,row.endTime,row.location]),[
        ['2026-12-14','13:00','15:50','國立中央大學 A1-001'],['2026-12-09','10:00','11:50','國立中央大學'],
        ['2026-12-11','09:00','10:50','國立中央大學 B2'],['2026-12-11','14:00','14:50','國立中央大學 B2']]);
    assert.ok(periods.every(row=>row.repeat==='weekly'&&row.until==='2026-12-25'));
    assert.equal(timetableDrafts('週一 1 課程','2026-12-22',{school:'ncu',until:'2026-12-25'}).length,0);
    assert.equal(timetableDrafts('週一 1 課程','2026-12-09',{school:'ncu',until:'2026-12-01'}).length,0);
});
test('stats count only personal records and keep duration and analytics unknown',()=>{
    const data=empty();
    data.visits.push({origin:'device',kind:'visit',station:'yingge',place:'',date:'2026-12-01'},{origin:'demo',kind:'visit',station:'taipei',date:'2026-12-01'});
    data.explorationNotes.push({level:'pass',station:'taipei',date:'2026-12-01'});
    const result=explorationStats(data,'2026');
    assert.equal(result.stations,1);
    assert.equal(result.places,0);
    assert.equal(result.durationMinutes,null);
    assert.deepEqual(result.passOnly,['taipei']);
});
