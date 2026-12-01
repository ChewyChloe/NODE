import {reviewImport} from '../core/calendar-import.js';
import {addCalendarOpportunity,earlyOptions} from '../core/calendar-view.js';
import {roleNames,interests,localDay,moveMonth,monthDays,eventsInMonth,newId} from './domain.js';
import {node,action,field,opts,formFor,card,photoData,download} from './ui.js';

const days = ['日','一','二','三','四','五','六'];
export function drawCompanion(parent, data, mood, onTap) {
    const hero=node('div',null,parent,'node-companion');
    hero.dataset.companion='';
    const button=action(hero,'',onTap,'node-buddy');
    button.dataset.companionTap='';
    node('span',null,button).dataset.companionName='';
    const image=node('img',null,button);
    image.alt='';image.dataset.companionImage='';
    const speech=node('span',null,hero,'node-speech');
    speech.dataset.companionCopy='';
    speech.setAttribute('aria-live','polite');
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
    if(p.avatar){const img=node('img',null,form,'node-avatar');img.alt='本機頭像';img.src=p.avatar;}
    field(form,'暱稱','name',{value:p.name,max:30});
    field(form,'更換頭像','avatar',{type:'file'});
    if(p.avatar)field(form,'移除本機頭像','removeAvatar',{type:'checkbox'});
    field(form,'陪伴角色','role',{options:Object.entries(roleNames),value:p.role});
    const group=node('fieldset',null,form,'node-checks');
    node('legend','探索興趣',group);
    for (const interest of interests) {
        const control=field(group,interest,'interest',{type:'checkbox',value:p.interests.includes(interest)});
        control.value=interest;
    }
    field(form,'常用出發地','origin',{value:p.origin});
    field(form,'常用目的地','destination',{value:p.destination});
    field(form,'個人探索目標','goal',{value:p.goal??'',max:90});
    field(form,'提前抵達偏好','early',{options:earlyOptions(),value:String(p.early??0)});
    field(form,'安全緩衝分鐘','buffer',{value:String(p.buffer),options:opts(['0','5','10','15','20'])});
    field(form,'應用程式內通知','notices',{type:'checkbox',value:p.notices});
    field(form,'允許主動按鈕取得定位','geo',{type:'checkbox',value:p.geo});
    field(form,'顯示順路公益入口','community',{type:'checkbox',value:p.community});
    node('p','設定只保存在這台裝置。定位僅在你按打卡時請求。',form,'node-note');
    finish();
}
export function commute(parent,ctx) {
    const row=ctx.data.routes.find(r=>r.id===ctx.ui.editRoute);
    const {form,finish}=formFor(parent,row?'更新通勤路線':'新增通勤路線',values=>{
        const selected=values.getAll('day').map(Number);
        if(!selected.length)throw new Error('請選擇至少一天通勤日');
        const value={id:row?.id??newId(),origin:values.get('origin').trim(),destination:values.get('destination').trim(),time:values.get('time'),days:selected};
        ctx.change(d=>{d.routes=d.routes.filter(r=>r.id!==value.id).concat(value);ctx.ui.editRoute=null;},'路線已儲存');
    });
    field(form,'出發地','origin',{value:row?.origin??ctx.data.profile.origin,required:true});
    field(form,'目的地','destination',{value:row?.destination??ctx.data.profile.destination,required:true});
    field(form,'出發時間','time',{type:'time',value:row?.time??'08:00',required:true});
    const weekdays=node('fieldset',null,form,'node-checks');
    node('legend','通勤星期',weekdays);
    days.forEach((day,index)=>{
        const box=field(weekdays,day,'day',{type:'checkbox',value:row?.days.includes(index)??false});
        box.value=String(index);
    });
    finish();
    if(!ctx.data.routes.length)card(parent,'還沒有常用路線','可以新增多條路線，依星期安排。');
    for(const item of ctx.data.routes){
        const panel=card(parent,item.origin+' → '+item.destination,'每週 '+item.days.map(d=>days[d]).join('、')+' · '+item.time,'purple');
        action(panel,'編輯',()=>{ctx.ui.editRoute=item.id;ctx.redraw();});
        action(panel,'刪除',()=>ctx.change(d=>{d.routes=d.routes.filter(x=>x.id!==item.id);},'路線已刪除'),'node-text');
    }
}
export function calendar(parent,ctx) {
    action(parent,'匯入 ICS／課表',()=>ctx.go('local-calendar-import'));
    addCalendarOpportunity(parent,ctx);
    const month=ctx.ui.month??localDay().slice(0,7);
    const rows=eventsInMonth(ctx.data.events,month);
    const toolbar=node('div',null,parent,'node-bar');
    action(toolbar,'上月',()=>{ctx.ui.month=moveMonth(month,-1);ctx.redraw();},'node-text');
    node('strong',month,toolbar);
    action(toolbar,'下月',()=>{ctx.ui.month=moveMonth(month,1);ctx.redraw();},'node-text');
    const grid=node('div',null,parent,'node-calendar');
    days.forEach(day=>node('b',day,grid));
    const leading=new Date(month+'-01T12:00Z').getUTCDay();
    for(let blank=0;blank<leading;blank++)node('span',null,grid);
    for(let i=1;i<=monthDays(month);i++){
        const date=month+'-'+String(i).padStart(2,'0');
        const count=rows.filter(r=>r.occurrence===date).length;
        const btn=action(grid,String(i),()=>{ctx.ui.calendarDate=date;ctx.redraw();},count?'has-event':'');
        btn.setAttribute('aria-label',date+(count?'，'+count+' 件行程':''));
        btn.setAttribute('aria-pressed',String(ctx.ui.calendarDate===date));
    }
    const item=ctx.data.events.find(e=>e.id===ctx.ui.editEvent);
    const {form,finish}=formFor(parent,item?'更新行程':'新增行程',values=>{
        const event={...item,id:item?.id??newId(),title:values.get('title').trim(),date:values.get('date'),
            time:values.get('time'),endTime:values.get('endTime'),location:values.get('location').trim(),early:values.get('early')===''?undefined:Number(values.get('early')),repeat:values.get('repeat'),until:values.get('until')};
        const [review]=reviewImport(ctx.data.events.filter(e=>e.id!==event.id),[event]);
        if(review.duplicate)throw new Error('這筆行程已存在');
        if(review.conflict&&!values.has('allowConflict'))throw new Error('行程時間重疊，請確認後再儲存');
        ctx.change(d=>{d.events=d.events.filter(e=>e.id!==event.id).concat(event);ctx.ui.editEvent=null;
            ctx.ui.month=event.date.slice(0,7);ctx.ui.calendarDate=null;},'行程已儲存');
    });
    field(form,'行程名稱','title',{value:item?.title,required:true});
    field(form,'日期','date',{type:'date',value:item?.date??ctx.ui.calendarDate??localDay(),required:true});
    field(form,'時間','time',{type:'time',value:item?.time??'13:00',required:true});
    field(form,'結束時間','endTime',{type:'time',value:item?.endTime??''});
    field(form,'行程地點','location',{value:item?.location??''});
    field(form,'提前抵達','early',{options:[['','跟隨偏好'],...earlyOptions()],value:item?.early??''});
    field(form,'重複規則','repeat',{options:[['none','不重複'],['daily','每天'],['weekly','每週']],value:item?.repeat??'none'});
    field(form,'重複截止日（選填）','until',{type:'date',value:item?.until??''});
    field(form,'確認可保留重疊行程','allowConflict',{type:'checkbox'});
    finish();
    const visible=rows.filter(e=>!ctx.ui.calendarDate||e.occurrence===ctx.ui.calendarDate);
    if(ctx.ui.calendarDate)action(parent,'顯示整月',()=>{ctx.ui.calendarDate=null;ctx.redraw();},'node-text');
    if(!visible.length)card(parent,'這段期間沒有行程','可選日期新增，所有變更留在這台裝置。');
    for(const e of visible.slice(0,60)){
        const panel=card(parent,e.title,e.occurrence+' · '+(e.allDay?'全天':e.time)+(e.endDate?' · 跨日至 '+e.endDate:'')+(e.repeat==='none'?'':' · 重複行程'),'purple');
        action(panel,'編輯',()=>{ctx.ui.editEvent=e.id;ctx.redraw();});
        action(panel,'刪除整組',()=>ctx.change(d=>{d.events=d.events.filter(x=>x.id!==e.id);},'行程已刪除'),'node-text');
    }
    if(visible.length>60)node('p','顯示前 60 筆，點日期可查看當天。',parent);
}
export function backups(parent,ctx) {
    card(parent,'這台裝置的備份','JSON 包含本地個人資料與照片。請存放在自己的裝置。','purple');
    action(parent,'匯出 JSON',()=>download(new Blob([ctx.repo.export(ctx.data)],{type:'application/json'}),'node-backup.json'));
    const {form,finish}=formFor(parent,'匯入並取代本機資料',async values=>{
        const file=values.get('backup');
        if(!file?.size||file.size>5_000_000)throw new Error('請選擇 5 MB 內的節點 JSON 備份');
        ctx.set(ctx.repo.import(await file.text()),'備份已匯入');
    });
    const input=field(form,'節點備份檔','backup',{type:'file',required:true});input.accept='.json,application/json';
    field(form,'我同意取代目前資料','replace',{type:'checkbox',required:true});
    finish();
    const clear=card(parent,'清除本機工作區','清除後可由先前備份還原。');
    if(ctx.ui.confirmClear) {
        action(clear,'確認清除',()=>{ctx.ui.confirmClear=false;try{ctx.set(ctx.repo.clear(),'本機工作區已清除');}
            catch(error){ctx.showError(error.message);}});
        action(clear,'取消',()=>{ctx.ui.confirmClear=false;ctx.redraw();},'node-text');
    } else action(clear,'清除資料',()=>{ctx.ui.confirmClear=true;ctx.redraw();},'node-text');
}
