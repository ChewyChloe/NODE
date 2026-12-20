import {roleNames,interests,newId,stations,localDay} from '../local/domain.js';
import {node,action,field,formFor,card} from '../local/ui.js';

// 通勤設定一頁完成：點選上下車站、選出發時間與通勤日，其他偏好收在「更多偏好」，用預設值即可。
const PLACES=[...stations.map(row=>row.name),'國立中央大學'];
const TIMES=['06:30','07:00','07:30','08:00','08:30','09:00','09:30','10:00','12:30','17:00','18:00'];
const ARRIVE=['08:00','09:00','10:00','11:00','13:00','14:00','15:00','16:00','17:00','18:30','19:00'];
export function welcome(parent,ctx){
    const profile=ctx.data.profile;
    card(parent,'在原本的路上，多探索一站','選好平常上下車的地方，首頁就會算出今天的空檔。','lime');
    const {form,finish}=formFor(parent,'完成，看今天的空檔',async values=>{
        const origin=values.get('origin')||'',destination=values.get('destination')||'';
        const days=values.getAll('day').map(Number);
        if(Boolean(origin)!==Boolean(destination))throw new Error('上車和下車的地方請一起選。');
        if(origin&&origin===destination)throw new Error('上車和下車的地方不能一樣。');
        if(origin&&!days.length)throw new Error('請選擇至少一天通勤日。');
        const time=values.get('time')||'08:00',arrive=values.get('arrive')||'10:00';
        const message=origin?'已設定通勤 '+origin+' → '+destination:'偏好已儲存，通勤路線先略過';
        if(await ctx.change(d=>{
            Object.assign(d.profile,{
                role:values.get('role')??d.profile.role,origin,destination,welcomeSeen:true,
                interests:values.getAll('interest'),buffer:Number(values.get('buffer')??d.profile.buffer),early:Number(values.get('early')??d.profile.early??0)
            });
            // The commute entered here becomes a real route, so it is not typed twice.
            if(origin&&!d.routes.some(r=>r.origin===origin&&r.destination===destination&&r.time===time))
                d.routes.push({id:newId(),origin,destination,time,days});
            // 「幾點前要到」存成每週重複的行程：首頁用它當期限，扣掉交通算出空檔。
            if(origin)for(const event of commuteEvents(destination,arrive,days,localDay()))
                if(!d.events.some(row=>row.importKey===event.importKey))d.events.push({id:newId(),...event});
        },message))ctx.go('home');
    });
    const known=value=>PLACES.includes(value)?value:'';
    field(form,'從哪裡上車','origin',{options:[['','先不設定'],...PLACES.map(name=>[name,name])],value:known(profile.origin)});
    field(form,'到哪裡下車','destination',{options:[['','先不設定'],...PLACES.map(name=>[name,name])],value:known(profile.destination)});
    field(form,'幾點前要到','arrive',{options:ARRIVE.map(time=>[time,time]),value:'10:00'});
    const week=node('fieldset',null,form,'node-checks welcome-week');
    node('legend','通勤日',week);
    ['日','一','二','三','四','五','六'].forEach((day,index)=>{
        field(week,day,'day',{type:'checkbox',value:index>=1&&index<=5}).value=String(index);
    });
    const more=node('details',null,form,'welcome-more');
    node('summary','更多偏好（可之後在「我的」調整）',more);
    field(more,'通常幾點出發（出發提醒用）','time',{options:TIMES.map(time=>[time,time]),value:'08:00'});
    field(more,'旅伴','role',{options:Object.entries(roleNames),value:profile.role});
    const group=node('fieldset',null,more,'node-checks');
    node('legend','探索興趣',group);
    for(const value of interests)field(group,value,'interest',{type:'checkbox',value:profile.interests.includes(value)}).value=value;
    field(more,'轉乘多留時間','buffer',{options:[0,5,10,15,20].map(n=>[String(n),n+' 分鐘']),value:String(profile.buffer)});
    field(more,'提早到達','early',{options:[...new Set([0,5,10,15,30,60,profile.early??0])].sort((a,b)=>a-b).map(n=>[String(n),n+' 分鐘']),value:String(profile.early??0)});
    finish();
    action(parent,'看看展示範例',()=>ctx.go('core-demo'),'node-text');
    action(parent,'稍後再設定',()=>finishSetup(ctx,'home'),'node-text');
}
async function finishSetup(ctx,route){
    if(await ctx.change(d=>{d.profile.welcomeSeen=true;},'首次設定已更新')){
        ctx.go(route);
    }
}

/** One weekly event per commute day, dated on that weekday's next occurrence from `today` (YYYY-MM-DD, Taipei). */
export function commuteEvents(destination,arrive,days,today){
    const base=new Date(today+'T12:00:00Z');
    return days.map(day=>{
        const at=new Date(base);at.setUTCDate(base.getUTCDate()+((day-base.getUTCDay()+7)%7));
        return {title:'到'+destination,date:at.toISOString().slice(0,10),time:arrive,repeat:'weekly',until:'',location:destination,
            importKey:'commute:'+destination+':'+day+':'+arrive};
    });
}
