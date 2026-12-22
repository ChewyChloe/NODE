import test from 'node:test';
import assert from 'node:assert/strict';
import {monthCells,pickerText} from '../src/local/picker.js';

test('picker text is Traditional Chinese and 24-hour whatever the browser language', ()=>{
    assert.equal(pickerText('time','13:05'),'13:05');
    assert.equal(pickerText('date','2031-01-01'),'2031年1月1日（三）');
    assert.match(pickerText('datetime-local','2031-12-25T09:30'),/12月25日（四） 09:30$/);
    assert.equal(pickerText('date',''),'選擇日期');
});
test('month cells start on Sunday and cover leap years', ()=>{
    assert.deepEqual(monthCells(2026,12).slice(0,3),[null,null,1]);
    assert.equal(monthCells(2028,2).filter(Boolean).length,29);
});
