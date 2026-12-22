import assert from 'node:assert/strict';
import test from 'node:test';
import {createGoogleCalendar,googleRows,withGoogleRows} from '../src/core/google-calendar.js';
import {calendarWindow} from '../src/core/calendar-import.js';
import {empty,validateData} from '../src/local/store.js';
import {outgoing,withDevicePhotos} from '../src/local/sync.js';

const at=text=>Date.parse(text+':00+08:00');
const item=(id,start,end,more={})=>({id,title:id,location:'',allDay:false,start:at(start),end:at(end),...more});
const own=(title,date,time,more={})=>({id:title+date,title,date,time,repeat:'none',until:'',...more});

test('timed, all-day, overnight and zero-length events become valid calendar rows',()=>{
    const rows=googleRows([item('會議','2026-12-23T10:00','2026-12-23T11:30',{location:'中央大學'}),item('夜車','2026-12-23T23:00','2026-12-24T01:00'),
        item('提醒','2026-12-23T09:00','2026-12-23T09:00',{title:''}),{id:'假',title:'假',location:'',allDay:true,start:'2026-12-25',end:'2026-12-26'}]);
    validateData({...empty(),events:withGoogleRows([],rows)});
    assert.deepEqual(rows.map(r=>[r.title,r.date,r.time,r.endTime,r.endDate,r.allDay]),[['會議','2026-12-23','10:00','11:30',undefined,undefined],
        ['夜車','2026-12-23','23:00','01:00','2026-12-24',undefined],['未命名行程','2026-12-23','09:00','',undefined,undefined],['假','2026-12-25','00:00','00:00','2026-12-26',true]]);
});
test('a read event is the next event used for the free time',()=>{
    const data=validateData({...empty(),events:withGoogleRows([],googleRows([item('會議','2026-12-23T10:00','2026-12-23T11:00')]))});
    assert.equal(calendarWindow(data,at('2026-12-23T07:00')).freeMinutes,180);
});
test('an update replaces Google rows, keeps their arrival setting and leaves own rows alone',()=>{
    const mine=[own('自己的','2026-12-23','08:00'),own('統計','2026-12-16','13:00',{repeat:'weekly'})];
    const first=withGoogleRows(mine,googleRows([item('a','2026-12-23T10:00','2026-12-23T11:00'),item('b','2026-12-23T12:00','2026-12-23T12:30')]));
    first.find(row=>row.title==='a').early=10;
    const next=withGoogleRows(first,googleRows([item('a','2026-12-23T10:30','2026-12-23T11:00'),item('統計','2026-12-23T13:00','2026-12-23T14:00')]));
    assert.deepEqual(next.map(row=>row.title),['自己的','統計','a'],'the weekly class typed by hand is not doubled');
    assert.deepEqual([next[2].time,next[2].early,next[2].id],['10:30',10,first.find(row=>row.title==='a').id]);
});
test('Google rows never enter the synced copy and survive a pull',()=>{
    const data=validateData({...empty(),events:withGoogleRows([own('自己的','2026-12-23','08:00')],googleRows([item('秘密','2026-12-23T10:00','2026-12-23T11:00')]))});
    assert.doesNotMatch(JSON.stringify(outgoing(data)),/秘密|google:/);
    assert.deepEqual(withDevicePhotos(outgoing(data),data).events,data.events);
});

function device(request){
    const saved=new Map(),box={data:empty(),now:at('2026-12-22T10:00'),calls:0};
    box.google=createGoogleCalendar({storage:{getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
        current:()=>box.data,blocked:()=>false,now:()=>box.now,change:async edit=>{const next=structuredClone(box.data);edit(next);box.data=validateData(next);return true;},
        request:async(...args)=>{box.calls++;return request(...args);}});
    return box;
}
test('nothing is read until the person turns it on, then at most every five minutes',async()=>{
    const box=device(async()=>({connected:true,complete:true,events:[item('a','2026-12-23T10:00','2026-12-23T11:00')]}));
    await box.google.auto();
    assert.equal(box.calls,0);
    await box.google.refresh();
    await box.google.auto();
    assert.equal(box.calls,1);
    box.now+=301000;await box.google.auto();
    assert.equal(box.calls,2);
    assert.equal(box.data.events.length,1);
    await box.google.leave();
    assert.deepEqual([box.data.events.length,box.google.state],[0,null]);
});
test('a failure or lost permission keeps the rows and says so instead of showing an empty day',async()=>{
    let answer=async()=>({connected:true,complete:true,events:[item('a','2026-12-23T10:00','2026-12-23T11:00')]});
    const box=device(()=>answer());
    await box.google.refresh();
    answer=async()=>{throw new Error('暫時無法連線');};
    await box.google.refresh();
    assert.deepEqual([box.google.status,box.data.events.length],['failed',1]);
    answer=async()=>({connected:false,reason:'expired'});
    await box.google.refresh();
    assert.deepEqual([box.google.state.lost,box.data.events.length],[true,1]);
});
