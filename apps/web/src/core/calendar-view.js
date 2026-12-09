import {icon} from '../icons.js';
import {eventFingerprint} from '../planning/journey.js';
import {withStateTimeout} from './state-panel.js';
import {addReviewedEvents,calendarWindow,parseICS,reviewImport,suggestScheduleText,timetableDrafts} from './calendar-import.js';
import {node,action,field,formFor,card,photoData,sheetRow} from '../local/ui.js';
import {localDay} from '../local/domain.js';
import {aiPanel,aiRequest,runAi} from './ai.js';

const weekday=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',weekday:'short'});
const datetime=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'});
export function earlyOptions(){
    return [0,5,10,15,20,30,45,60,90,120].map(value=>[String(value),value+' 分鐘']);
}
export function calendarPlanFor({next,deadline,freeFrom,commute},profile){
    return {eventId:next.id,eventVersion:eventFingerprint(next),origin:commute?.origin??profile.origin,
        destination:next.location??'',depart:datetime.format(Math.ceil(freeFrom/60_000)*60_000).replace(' ','T'),
        arrive:datetime.format(deadline).replace(' ','T')};
}
export function addCalendarOpportunity(parent,ctx){
    const window=calendarWindow(ctx.data);
    if(!window)return;
    const {next,deadline,freeFrom,freeMinutes,commute}=window;
    const box=card(parent,'下一個行程：'+next.title,next.occurrence+' '+next.time+(next.location?'・'+next.location:''),'lime');
    node('p','抵達期限 '+datetime.format(deadline)+'。'+(freeMinutes===null?'前一個行程缺少結束時間，空檔待確認。':'行事曆空檔 '+freeMinutes+' 分鐘，尚未扣除交通。'),box);
    if(commute)node('p','相符的常用路線：'+commute.origin+' → '+commute.destination+'，平常 '+commute.time+' 出發。',box);
    const prepare=route=>{
        ctx.ui.calendarPlan=calendarPlanFor(window,ctx.data.profile);
        ctx.go(route);
    };
    if(freeMinutes>0){
        action(box,'查看可行探索',()=>prepare('plan'));
        action(box,'儲存為本機行程',()=>prepare('core-journeys'),'node-text');
    }
}
export async function localTextFromImage(file,mode='text'){
    if(document.body.hasAttribute('data-local-ocr')){
        const response=await withStateTimeout(signal=>fetch('/api/local-ocr?mode='+encodeURIComponent(mode),{
            method:'POST',signal,headers:{'Content-Type':file.type,'X-Node-Local-OCR':'1'},body:file
        }),{timeout:18000});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error??'本機 OCR 無法完成');
        return result;
    }
    if(!globalThis.TextDetector||!globalThis.createImageBitmap)return null;
    const bitmap=await createImageBitmap(file);
    try {
        if(bitmap.width*bitmap.height>16_000_000)throw new Error('圖像像素過多');
        const rows=await new TextDetector().detect(bitmap);
        return {text:rows.map(row=>row.rawValue).join('\n').slice(0,6000),source:'device'};
    } finally {bitmap.close();}
}

export function calendarImport(parent,ctx){
    const state=ctx.ui.calendarImport??={rows:[],warnings:[]};
    const picker=node('section',null,parent,'calendar-import-options');
    function source(title,name,symbol,actionLabel,accept){
        const input=field(picker,title,name,{type:'file'});
        input.accept=accept;
        const label=input.closest('label');
        const display=label.querySelector('.node-file-display');
        display.querySelector('strong').textContent=actionLabel;
        const filename=display.querySelector('span');
        filename.hidden=true;
        input.addEventListener('change',()=>{filename.hidden=!input.files.length;});
        const mark=node('span',null,label,'calendar-source-icon');
        mark.innerHTML=icon(symbol);
        label.prepend(mark);
        return input;
    }
    const file=source('ICS 行事曆','ics','cal','選擇 ICS','.ics,text/calendar');
    const photo=source('課表圖片','image','passport','選擇圖片','image/png,image/jpeg,image/webp');
    const notice=node('p',null,picker,'node-note');notice.setAttribute('role','status');
    let activeFile;
    let revision=0;
    file.addEventListener('change',async()=>{
        const selected=file.files[0],current=++revision;
        if(!selected)return;
        try{
            if(selected.size>1_000_000)throw new Error('ICS 檔案大小上限為 1 MB');
            const result=parseICS(await selected.text());
            if(current===revision&&file.isConnected){
                state.rows=result.events.map(row=>({...row,selected:true}));state.warnings=result.warnings;ctx.redraw();
            }
        }catch(error){if(current===revision)notice.textContent=error.message;}
    });
    photo.addEventListener('change',async()=>{
        activeFile=photo.files[0];
        const current=++revision;
        try{
            const preview=await photoData(activeFile);
            if(preview&&current===revision&&photo.isConnected){
                state.image=preview;state.sourceFile=activeFile;state.imageText='';
                ctx.redraw();
            }
        }catch(error){if(current===revision)notice.textContent=error.message;}
    });
    if(state.image){
        const image=node('img',null,parent,'node-journal-photo');image.src=state.image;image.alt='待核對的課表原圖預覽';
        const text=field(parent,'OCR 或手動抄錄','ocr',{type:'textarea',value:state.imageText??'',max:6000});
        text.addEventListener('input',()=>{state.imageText=text.value;});
        action(parent,'從文字建立待核對草稿',()=>{
            const draft=suggestScheduleText(text.value);
            if(!draft){notice.textContent='文字沒有唯一日期與可確認的時間，請逐列填寫。';return;}
            state.rows.push(draft);ctx.redraw();
        },'node-text');
        action(parent,'帶入公告草稿',()=>{
            if(!text.value.trim()){notice.textContent='請先抄錄或辨識公告文字。';return;}
            ctx.ui.announcementText=text.value.trim().slice(0,3000);
            ctx.go('local-announcement');
        },'node-text');
        const ocrMode=field(parent,'圖片文字版型','ocrMode',{options:[['text','海報或公告'],['table','課表'],['sparse','站牌或零散文字']],value:'text'});
        action(parent,'嘗試本地 OCR',async()=>{
            if(!activeFile){
                notice.textContent='本機辨識使用目前課表預覽，請逐字核對結果。';
            }
            const current=++revision;
            try{
                const input=state.sourceFile??await (await fetch(state.image)).blob();
                const result=await localTextFromImage(input,ocrMode.value);
                if(current!==revision||!photo.isConnected)return;
                notice.textContent=result?.text?'已擷取文字，請對照圖片。'+(result.meanTokenConfidence==null?'':'辨識平均可信度 '+result.meanTokenConfidence+'／100。'):'此瀏覽器無可信本地 OCR 結果，請手動填寫。';
                if(result?.text){text.value=result.text;state.imageText=result.text;}
            }catch{if(current===revision)notice.textContent='本地辨識未完成，請手動填寫。';}
        },'node-text');
        aiPanel(parent,'AI 活動海報解析',tools=>{
            const read=action(tools,'AI 讀取海報',()=>runAi(read,notice,async()=>{
                const result=await aiRequest('/api/ai/poster',{image:state.image,today:localDay()});
                if(!photo.isConnected)return;
                const registration={none:'免報名',required:'須報名','on-site-ticket':'現場購票',full:'已額滿',unknown:'未標示'}[result.registration];
                state.rows.push({title:result.title??'',date:result.startDate??'',time:result.startTime??'',endTime:result.endTime??'',
                    endDate:result.endDate&&result.endDate!==result.startDate?result.endDate:'',location:result.venue??'',repeat:'none',until:'',selected:false});
                state.warnings=[...state.warnings,'AI 草稿（尚未勾選匯入）：費用「'+(result.fee??'未標示')+'」・報名「'+registration+'」'+
                    (result.unreadable.length?'・看不清楚：'+result.unreadable.join('、'):'')+'。AI 可能看錯，請逐欄對照海報。'];
                ctx.redraw();
            }));
        });
    }
    const weekly=sheetRow(parent,'課表匯入',{subtitle:'依節次建立每週課程，到學期最後一天'});
    node('p','一行一門課，例如「週三 3-4 課程名稱｜E1-137」或「週三 10:00-11:50 課程名稱｜教室」。不用匯入的課直接不寫。',weekly,'node-note');
    const school=field(weekly,'節次對照','school',{options:[['ncu','國立中央大學（1–8、Z 節）'],['','不用節次，只寫時間']],value:state.school??'ncu'});
    const from=field(weekly,'從哪天開始','timetableFrom',{type:'date',value:state.timetableFrom??localDay()});
    const until=field(weekly,'學期最後一天','timetableUntil',{type:'date',value:state.timetableUntil??''});
    const lines=field(weekly,'課程','timetable',{type:'textarea',value:state.timetable??'',max:4000});
    const keep=()=>Object.assign(state,{school:school.value,timetableFrom:from.value,timetableUntil:until.value,timetable:lines.value});
    for(const input of [school,from,until,lines])input.addEventListener('input',keep);
    node('p','國定假日、停課與補課不會自動扣除，請對照校曆，在「我的行事曆」刪除或調整那幾堂。',weekly,'node-note');
    const weeklyNote=node('p',null,weekly,'node-note');weeklyNote.setAttribute('role','status');
    action(weekly,'建立每週課程',()=>{
        keep();
        if(!until.value){weeklyNote.textContent='請填學期最後一天。';return;}
        const result=timetableDrafts(lines.value,from.value,{school:school.value,until:until.value});
        if(!result.length){weeklyNote.textContent='沒有可建立的課程：請確認日期，以及每行是「星期 節次或時間 課名｜教室」。';return;}
        state.rows.push(...result.slice(0,60));
        weekly.sheet.addEventListener('close',()=>ctx.redraw(),{once:true});weekly.sheet.close();
    });
    for(const warning of state.warnings)node('p',warning,parent,'node-note');
    const manualRow=action(parent,'新增人工核對列',()=>{
        state.rows.push({title:'',date:localDay(),time:'09:00',endTime:'',location:'',repeat:'none',until:'',selected:true});
        ctx.redraw();
    });
    manualRow.classList.add('calendar-manual-row');
    if(!state.rows.length)return;
    const {form,finish}=formFor(parent,'確認匯入已選行程',values=>{
        const selected=state.rows.filter(row=>row.selected).map(({selected,...row})=>row);
        if(!selected.length)throw new Error('請至少勾選一筆');
        ctx.change(draft=>{
            const count=addReviewedEvents(draft,selected,{allowConflict:values.has('allowConflict'),applyUpdates:values.has('applyUpdates')});
            if(!count)throw new Error('選取的行程已經存在');
            ctx.ui.calendarImport={rows:[],warnings:[]};
            ctx.ui.month=selected[0].date.slice(0,7);
        },'行事曆匯入完成');
    });
    const feedback=[];
    state.rows.forEach((row,index)=>{
        const block=card(form,'核對第 '+(index+1)+' 筆',null,'cream');
        const info=node('p','',block,'node-note');feedback.push(info);
        const checked=field(block,'匯入這筆','pick'+index,{type:'checkbox',value:row.selected});
        checked.addEventListener('change',()=>{row.selected=checked.checked;report();});
        for(const [key,label,type] of [['title','行程名稱','text'],['date','開始日期','date'],['time','開始時間','time'],
            ['endTime','結束時間','time'],['endDate','結束日期（跨日或全天）','date'],['location','地點','text'],['until','重複截止日','date']]){
            const input=field(block,label,key+index,{type,value:row[key]??''});
            input.addEventListener('input',()=>{row[key]=input.value;report();});
        }
        const allDay=field(block,'全天行程','allDay'+index,{type:'checkbox',value:row.allDay});
        allDay.addEventListener('change',()=>{row.allDay=allDay.checked;});
        if(row.excludeDates?.length)node('p','例外日期：'+row.excludeDates.join('、'),block,'node-note');
        const repeat=field(block,'重複規則','repeat'+index,{options:[['none','不重複'],['daily','每天'],['weekly','每週']],value:row.repeat});
        repeat.addEventListener('change',()=>{row.repeat=repeat.value;if(row.repeat==='none')row.until='';report();});
    });
    function report(){
        try{
            const selected=state.rows.filter(row=>row.selected&&row.date&&row.time&&row.title.trim());
            const results=reviewImport(ctx.data.events,selected);
            state.rows.forEach((row,index)=>{
                const result=results[selected.indexOf(row)];
                const day=row.date?weekday.format(new Date(row.date+'T12:00:00+08:00')):'未選日期';
                feedback[index].textContent=day+'・'+(result?.duplicate?(result.update?'重複，匯入時略過；可明確選擇更新既有行程':'重複，匯入時略過'):result?.conflict?'與既有或同批行程重疊':'請核對日期、時間和地點');
            });
        }catch{feedback.forEach(item=>item.textContent='請先修正日期或時間');}
    }
    field(form,'更新已核對的相同 ICS 識別碼','applyUpdates',{type:'checkbox'});
    field(form,'我已確認仍要匯入重疊行程','allowConflict',{type:'checkbox'});
    finish();
    report();
}
