import {clearLookups} from '../core/data-gaps.js';
import {backupLimit} from './store.js';
import {isGoogleEvent} from '../core/google-calendar.js';
import {reviewImport} from '../core/calendar-import.js';
import {addCalendarOpportunity,earlyOptions} from '../core/calendar-view.js';
import {roleNames,interests,localDay,moveMonth,monthDays,eventsInMonth,newId} from './domain.js';
import {node,action,field,opts,formFor,card,photoData,download,sheetRow,moreFields,openSheet,stationInput} from './ui.js';
import {paintCompanion} from './companion-view.js';

const days = ['日','一','二','三','四','五','六'];
export function drawCompanion(parent, data, mood, onTap, label='和旅伴互動') {
    const hero=node('div',null,parent,'node-companion');
    hero.dataset.companion='';
    const button=action(hero,'',onTap,'node-buddy');
    button.dataset.companionTap='';
    button.setAttribute('aria-label',label);
    node('span',null,button).dataset.companionName='';
    const image=node('img',null,button);
    image.alt='';image.dataset.companionImage='';
    if(data.profile.companionPins?.includes(data.profile.role)&&data.visits.some(row=>row.origin==='device'&&row.kind==='visit'&&
        row.role===data.profile.role&&row.station==='taoyuan'&&row.place==='tour-attraction_376430000a_001423')){
        const pin=node('img',null,hero,'companion-travel-pin');
        pin.src='assets/taoyuan/stamps/rail-vision.webp';pin.alt='鐵道旅行徽章';
    }
    const speech=node('span',null,hero,'node-speech');
    speech.dataset.companionCopy='';
    speech.setAttribute('aria-live','polite');
    // Paint now: some pages build this after the app-wide companion refresh has already run.
    if(mood?.state)paintCompanion(hero,data.profile.role,mood);
    if(label!=='和旅伴互動')button.setAttribute('aria-label',label);
    return hero;
}
export function personalSettings(parent,ctx) {
    const p=ctx.data.profile;
    const {form,finish}=formFor(parent,'儲存設定',async values=>{
        const avatar=await photoData(values.get('avatar'));
        await ctx.change(d=>{d.profile={...d.profile,
            name:values.get('name').trim(),avatar:avatar??(values.has('removeAvatar')?'':p.avatar),role:values.get('role'),
            interests:values.getAll('interest'),origin:values.get('origin').trim(),destination:values.get('destination').trim(),
            goal:values.get('goal').trim(),early:Number(values.get('early')),buffer:Number(values.get('buffer')),notices:values.has('notices'),geo:values.has('geo'),community:values.has('community')
        };},'設定已儲存');
    });
    const identity=node('div',null,form,'settings-identity');
    if(p.avatar){const img=node('img',null,identity,'node-avatar');img.alt='本機頭像';img.src=p.avatar;}
    else drawCompanion(identity,ctx.data,ctx.mood,()=>ctx.go('local-avatar'),'更換大頭貼');
    const copy=node('div',null,identity);
    node('strong',p.name||'我的節點',copy);
    node('p',roleNames[p.role],copy,'node-note');
    field(form,'暱稱','name',{value:p.name,max:30});
    field(form,'旅伴','role',{options:Object.entries(roleNames),value:p.role});
    const group=node('fieldset',null,form,'node-checks');
    node('legend','探索興趣',group);
    for (const interest of interests) {
        const control=field(group,interest,'interest',{type:'checkbox',value:p.interests.includes(interest)});
        control.value=interest;
    }
    const trip=moreFields(form,'通勤與時間偏好');
    stationInput(field(trip,'常用出發地','origin',{value:p.origin}));
    stationInput(field(trip,'常用目的地','destination',{value:p.destination}));
    field(trip,'提前抵達偏好','early',{options:earlyOptions(),value:String(p.early??0)});
    field(trip,'轉乘多留時間（分鐘）','buffer',{value:String(p.buffer),options:opts(['0','5','10','15','20'])});
    field(trip,'個人探索目標','goal',{value:p.goal??'',max:90});
    const look=moreFields(form,'頭像照片');
    field(look,'更換頭像','avatar',{type:'file'});
    if(p.avatar)field(look,'移除本機頭像','removeAvatar',{type:'checkbox'});
    field(form,'應用程式內通知','notices',{type:'checkbox',value:p.notices});
    field(form,'允許主動按鈕取得定位','geo',{type:'checkbox',value:p.geo});
    field(form,'顯示順路公益入口','community',{type:'checkbox',value:p.community});
    finish();
}
export function commute(parent,ctx) {
    const row=ctx.data.routes.find(r=>r.id===ctx.ui.editRoute);
    const {form,finish}=formFor(parent,row?'更新通勤路線':'新增通勤路線',values=>{
        const selected=values.getAll('day').map(Number);
        if(!selected.length)throw new Error('請選擇至少一天通勤日');
        const value={id:row?.id??newId(),origin:values.get('origin').trim(),destination:values.get('destination').trim(),time:values.get('time'),days:selected};
        if(value.origin===value.destination)throw new Error('出發地和目的地不能一樣。');
        ctx.change(d=>{d.routes=d.routes.filter(r=>r.id!==value.id).concat(value);ctx.ui.editRoute=null;},'路線已儲存');
    });
    stationInput(field(form,'出發地','origin',{value:row?.origin??ctx.data.profile.origin,required:true}));
    stationInput(field(form,'目的地','destination',{value:row?.destination??ctx.data.profile.destination,required:true}));
    field(form,'出發時間','time',{type:'time',value:row?.time??'08:00',required:true});
    const weekdays=node('fieldset',null,form,'node-checks');
    weekdays.classList.add('welcome-week');node('legend','通勤日',weekdays);
    days.forEach((day,index)=>{
        const box=field(weekdays,day,'day',{type:'checkbox',value:row?row.days.includes(index):index>=1&&index<=5});
        box.value=String(index);
    });
    finish();
    if(row)action(parent,'取消編輯',()=>{ctx.ui.editRoute=null;ctx.redraw();},'node-text');
    if(!ctx.data.routes.length)card(parent,'還沒有常用路線','可以新增多條路線，依星期安排。');
    for(const item of ctx.data.routes){
        const panel=card(parent,item.origin+' → '+item.destination,'每週 '+item.days.map(d=>days[d]).join('、')+' · '+item.time,'purple');
        action(panel,'編輯',()=>{ctx.ui.editRoute=item.id;ctx.redraw();});
        action(panel,'刪除',()=>ctx.remove(d=>{d.routes=d.routes.filter(x=>x.id!==item.id);},'路線已刪除'),'node-text');
    }
}
export function calendar(parent,ctx) {
    action(parent,'Google 行事曆／匯入課表',()=>ctx.go('local-calendar-import'));
    addCalendarOpportunity(parent,ctx);
    const month=ctx.ui.month??localDay().slice(0,7);
    const rows=eventsInMonth(ctx.data.events,month);
    const toolbar=node('div',null,parent,'node-bar node-month-bar');
    action(toolbar,'上月',()=>{ctx.ui.month=moveMonth(month,-1);ctx.ui.calendarWeek=null;ctx.redraw();},'node-text');
    node('strong',month,toolbar);
    action(toolbar,'下月',()=>{ctx.ui.month=moveMonth(month,1);ctx.ui.calendarWeek=null;ctx.redraw();},'node-text');
    // Weeks of this month, Sunday first. Narrow phones show one week as a list; wider screens show the whole month.
    const leading=new Date(month+'-01T12:00Z').getUTCDay();
    const total=monthDays(month),weekCount=Math.ceil((leading+total)/7);
    const dateOf=i=>month+'-'+String(i).padStart(2,'0');
    const weekOf=date=>date?.startsWith(month)?Math.floor((leading+Number(date.slice(8))-1)/7):null;
    let week=ctx.ui.calendarWeek==='last'?weekCount-1:ctx.ui.calendarWeek??weekOf(ctx.ui.calendarDate)??weekOf(localDay())??0;
    week=Math.min(Math.max(week,0),weekCount-1);
    const first=Math.max(1,week*7-leading+1),last=Math.min(total,(week+1)*7-leading);
    const weekBar=node('div',null,parent,'node-bar node-week-bar');
    action(weekBar,'上週',()=>{
        if(week>0)ctx.ui.calendarWeek=week-1;else{ctx.ui.month=moveMonth(month,-1);ctx.ui.calendarWeek='last';}
        ctx.redraw();
    },'node-text');
    node('strong',Number(month.slice(5))+'/'+first+'–'+Number(month.slice(5))+'/'+last,weekBar);
    action(weekBar,'下週',()=>{
        if(week<weekCount-1)ctx.ui.calendarWeek=week+1;else{ctx.ui.month=moveMonth(month,1);ctx.ui.calendarWeek=0;}
        ctx.redraw();
    },'node-text');
    const grid=node('div',null,parent,'node-calendar');
    days.forEach(day=>node('b',day,grid));
    for(let blank=0;blank<leading;blank++)node('span',null,grid);
    for(let i=1;i<=total;i++){
        const date=dateOf(i);
        const count=rows.filter(r=>r.occurrence===date).length;
        const btn=action(grid,'',()=>{ctx.ui.calendarDate=date;ctx.ui.calendarWeek=weekOf(date);ctx.redraw();},count?'has-event':'');
        node('span','星期'+days[(leading+i-1)%7],btn,'node-day-name');
        node('span',String(i),btn,'node-day-number');
        node('span',count?count+' 件行程':'',btn,'node-day-count');
        if(weekOf(date)!==week)btn.dataset.otherWeek='';
        btn.setAttribute('aria-label',date+(count?'，'+count+' 件行程':''));
        btn.setAttribute('aria-pressed',String(ctx.ui.calendarDate===date));
    }
    const item=ctx.data.events.find(e=>e.id===ctx.ui.editEvent);
    const compose=sheetRow(parent,item?'編輯行程':'新增行程',{className:'calendar-compose',subtitle:item?item.title:'名稱、日期、時間',key:'calendar-compose'});
    if(item)openSheet(compose);
    const {form,finish}=formFor(compose,item?'更新行程':'新增行程',values=>{
        const event={...item,id:item?.id??newId(),title:values.get('title').trim(),date:values.get('date'),
            time:values.get('time'),endTime:values.get('endTime'),location:values.get('location').trim(),early:values.get('early')===''?undefined:Number(values.get('early')),repeat:values.get('repeat'),until:values.get('until')};
        const [review]=reviewImport(ctx.data.events.filter(e=>e.id!==event.id),[event]);
        if(review.duplicate)throw new Error('這筆行程已存在');
        if(review.conflict&&!values.has('allowConflict')){form.querySelector('.node-more-fields').open=true;throw new Error('行程時間重疊，若要保留請勾選「確認可保留重疊行程」');}
        compose.sheet.close();
        ctx.change(d=>{d.events=d.events.filter(e=>e.id!==event.id).concat(event);ctx.ui.editEvent=null;
            ctx.ui.month=event.date.slice(0,7);ctx.ui.calendarDate=null;},'行程已儲存');
    });
    field(form,'行程名稱','title',{value:item?.title,required:true});
    field(form,'日期','date',{type:'date',value:item?.date??ctx.ui.calendarDate??localDay(),required:true});
    field(form,'時間','time',{type:'time',value:item?.time??'13:00',required:true});
    field(form,'行程地點','location',{value:item?.location??''});
    const extra=moreFields(form,'更多（結束時間、重複、提前抵達）');
    field(extra,'結束時間','endTime',{type:'time',value:item?.endTime??''});
    field(extra,'重複規則','repeat',{options:[['none','不重複'],['daily','每天'],['weekly','每週']],value:item?.repeat??'none'});
    field(extra,'重複截止日（選填）','until',{type:'date',value:item?.until??''});
    field(extra,'提前抵達','early',{options:[['','跟隨偏好'],...earlyOptions()],value:item?.early??''});
    field(extra,'確認可保留重疊行程','allowConflict',{type:'checkbox'});
    finish();
    const visible=rows.filter(e=>!ctx.ui.calendarDate||e.occurrence===ctx.ui.calendarDate);
    if(ctx.ui.calendarDate)action(parent,'顯示整月',()=>{ctx.ui.calendarDate=null;ctx.redraw();},'node-text');
    if(!visible.length)card(parent,'這段期間沒有行程','可選日期新增，或連接 Google 行事曆。');
    for(const e of visible.slice(0,60)){
        const panel=card(parent,e.title,e.occurrence+' · '+(e.allDay?'全天':e.time)+(e.endDate?' · 跨日至 '+e.endDate:'')+(e.repeat==='none'?'':' · 重複行程'),'purple');
        if(isGoogleEvent(e)){node('p','來自 Google 行事曆，請在 Google 修改。',panel,'node-note');continue;}
        action(panel,'編輯',()=>{ctx.ui.editEvent=e.id;ctx.redraw();});
        action(panel,'刪除整組',()=>ctx.remove(d=>{d.events=d.events.filter(x=>x.id!==e.id);},'行程已刪除'),'node-text');
    }
    if(visible.length>60)node('p','顯示前 60 筆，點日期可查看當天。',parent);
}
export function backups(parent,ctx) {
    if(ctx.ui.demoWorkspace){node('p','請先離開示意工作區，再管理正式備份。',parent);return;}
    card(parent,'這台裝置的備份','JSON 包含本地個人資料與照片。請存放在自己的裝置。','purple');
    const capacity=node('p',null,parent,'node-note');
    ctx.repo.estimate().then(estimate=>{
        if(!estimate||!Number.isFinite(estimate.usage)||!Number.isFinite(estimate.quota))return;
        capacity.textContent='此網站已使用約 '+(estimate.usage/1048576).toFixed(1)+' MB，瀏覽器估計配額約 '+Math.round(estimate.quota/1048576)+' MB。';
    });
    const exportStatus=node('p',null,parent,'node-note');
    exportStatus.setAttribute('role','status');
    action(parent,'匯出 JSON',async()=>{
        const blob=new Blob([ctx.repo.export(ctx.data)],{type:'application/json'});
        if(!window.nodeNative){download(blob,'node-backup.json');return;}
        try{await window.nodeNative.shareFile(blob,'node-backup.json','節點私人備份');}
        catch{exportStatus.textContent='未完成匯出，現有資料仍保留。';}
    });
    const {form,finish}=formFor(parent,'預覽備份',async values=>{
        const file=values.get('backup');
        if(!file?.size||file.size>backupLimit)throw new Error('請選擇 64 MiB 內的節點 JSON 備份');
        ctx.ui.backupPreview=ctx.repo.preview(await file.text());
        ctx.redraw();
    });
    const input=field(form,'節點備份檔','backup',{type:'file',required:true});input.accept='.json,application/json';
    finish();
    const candidate=ctx.ui.backupPreview;
    if(candidate){
        const preview=card(parent,'匯入預覽',
            candidate.events.length+' 件行程・'+candidate.entries.length+' 則日誌・'+candidate.visits.length+' 筆探索紀錄・'+
            (candidate.stationBookmarks.length+candidate.favorites.length)+' 筆收藏','lime');
        action(preview,'匯入並取代本機資料',async()=>{
            try{const saved=await ctx.repo.save(candidate,{replace:true});ctx.ui.backupPreview=null;ctx.set(saved,'備份已匯入');}
            catch(error){ctx.showError(error.message);}
        });
        action(preview,'取消匯入',()=>{ctx.ui.backupPreview=null;ctx.redraw();},'node-text');
    }
    const clear=card(parent,'清除本機工作區','清除後可由先前備份還原。這台裝置會停止同步，帳號裡的紀錄不受影響。');
    if(ctx.ui.confirmClear) {
        action(clear,'確認清除',async()=>{ctx.ui.confirmClear=false;ctx.sync.forget();await ctx.google.leave();try{ctx.set(await ctx.repo.clear(),'本機工作區已清除');clearLookups();}
            catch(error){ctx.showError(error.message);}});
        action(clear,'取消',()=>{ctx.ui.confirmClear=false;ctx.redraw();},'node-text');
    } else action(clear,'清除資料',()=>{ctx.ui.confirmClear=true;ctx.redraw();},'node-text');
}
