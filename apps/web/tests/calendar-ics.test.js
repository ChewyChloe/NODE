import test from 'node:test';
import assert from 'node:assert/strict';
import {addReviewedEvents,parseICS,reviewImport} from '../src/core/calendar-import.js';

const ics=(...lines)=>['BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:a@x','SUMMARY:微積分',...lines,'END:VEVENT','END:VCALENDAR'].join('\r\n');
const brief=text=>parseICS(text).events.map(row=>[row.date,row.time,row.endTime,row.repeat,row.until,row.importKey]);

test('Google style weekly BYDAY becomes one weekly event per weekday', ()=>{
    const text=ics('DTSTART;TZID=Asia/Taipei:20270222T100000','DTEND;TZID=Asia/Taipei:20270222T115000',
        'RRULE:FREQ=WEEKLY;WKST=SU;UNTIL=20270618T155959Z;BYDAY=MO,WE','EXDATE;TZID=Asia/Taipei:20270303T100000');
    assert.deepEqual(brief(text),[
        ['2027-02-22','10:00','11:50','weekly','2027-06-18','a@x'],
        ['2027-02-24','10:00','11:50','weekly','2027-06-18','a@x#3']]);
    assert.equal(parseICS(text).events[0].excludeDates,undefined);
    assert.deepEqual(parseICS(text).events[1].excludeDates,['2027-03-03']);
    const data={events:[]};
    assert.equal(addReviewedEvents(data,parseICS(text).events),2);
    assert.ok(reviewImport(data.events,parseICS(text).events).every(row=>row.duplicate&&!row.update),'importing twice adds nothing');
});
test('COUNT is shared across weekdays', ()=>{
    const rows=brief(ics('DTSTART;TZID=Asia/Taipei:20270222T100000','DURATION:PT1H30M','RRULE:FREQ=WEEKLY;COUNT=3;BYDAY=MO,WE'));
    assert.deepEqual(rows.map(row=>[row[0],row[2],row[4]]),[['2027-02-22','11:30','2027-03-01'],['2027-02-24','11:30','2027-02-24']]);
});
test('rules that cannot be represented are still sent to manual review', ()=>{
    for(const rule of ['FREQ=WEEKLY;INTERVAL=2;BYDAY=MO','FREQ=MONTHLY;BYDAY=1MO','FREQ=WEEKLY;BYDAY=TU','FREQ=DAILY;BYDAY=MO']){
        const result=parseICS(ics('DTSTART;TZID=Asia/Taipei:20270222T100000','RRULE:'+rule));
        assert.deepEqual([result.events.length,result.warnings.length],[0,1],rule);
    }
    assert.equal(parseICS(ics('DTSTART:20270221T200000Z','RRULE:FREQ=WEEKLY;BYDAY=SU,MO')).events.length,0);
    assert.equal(parseICS(ics('DTSTART:20270222T020000Z','DURATION:oops')).events.length,0);
});
