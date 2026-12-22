import assert from 'node:assert/strict';
import test from 'node:test';
import {findGrid,tidyText,timetableLines} from '../src/core/timetable-grid.js';
import {timetableDrafts} from '../src/core/calendar-import.js';

const cell=(column,row,text='',lastRow=row)=>({column,row,lastRow,text});
const header=['節次','星期一','星期二','星期三','星期四','星期五'].map((text,column)=>cell(column,0,text));

test('a drawn grid is found and a merged cell keeps its span',()=>{
    const width=360,height=240,grey=new Uint8Array(width*height).fill(255);
    for(let x=0;x<=width;x+=60)for(let y=0;y<height;y++)grey[y*width+Math.min(x,width-1)]=90;
    for(let y=0;y<=height;y+=48)for(let x=0;x<width;x++)if(!(y===96&&x>60&&x<120))grey[Math.min(y,height-1)*width+x]=90;
    const grid=findGrid(grey,width,height);
    assert.equal(grid.columns.length,7);
    assert.equal(grid.rows.length,6);
    assert.deepEqual(grid.cells.filter(row=>row.lastRow>row.row),[{column:1,row:1,lastRow:2}]);
    assert.equal(findGrid(new Uint8Array(width*height).fill(200),width,height),null);
});

test('cells become lines the timetable import accepts',()=>{
    const {lines,unread}=timetableLines([...header,cell(0,1,'1'),cell(0,2,'2'),cell(0,3,'3'),
        cell(2,1,'微積分\nM-107',2),cell(1,3,'經濟學原理\n11-012'),cell(3,1,'？')]);
    assert.deepEqual(lines,['週一 3 經濟學原理｜11-012','週二 1-2 微積分｜M-107']);
    assert.equal(unread,1);
    assert.equal(timetableDrafts(lines.join('\n'),'2026-12-21',{school:'ncu',until:'2027-01-15'}).length,2);
});

test('repeated cells join and unclear weekdays are reported, not hidden',()=>{
    const result=timetableLines([cell(0,1,'08:00-08:50'),cell(0,2,'9:00~9:50'),cell(2,1,'國文'),cell(2,2,'國文'),cell(5,1,'')]);
    assert.deepEqual(result.lines,['週二 08:00-09:50 國文']);
    assert.equal(result.assumedDays,true);
    assert.deepEqual(timetableLines([cell(0,0,'公告'),cell(1,0,'內容')]).lines,[]);
});

test('spaces between Chinese characters are removed, others stay',()=>{
    assert.equal(tidyText('微 積 分 \n\n Data Structures'),'微積分\nData Structures');
});
