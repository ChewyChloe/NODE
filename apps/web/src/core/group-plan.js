import {node,action,field,formFor,card} from '../local/ui.js';
import {dayAt,localDay,newId,stations} from '../local/domain.js';

export function groupIntersection(participants){
    if(!participants.length)return null;
    const start=Math.max(...participants.map(p=>dayAt(p.date,p.start)));
    const end=Math.min(...participants.map(p=>dayAt(p.date,p.end)));
    return start<end?{start,end,minutes:(end-start)/60000}:null;
}
export function rankMeetingPoints(participants,candidates){
    return candidates.flatMap(candidate=>{
        const times=participants.map(person=>candidate.minutes?.[person.id]);
        if(!times.length||times.some(n=>!Number.isFinite(n)||n<0))return [];
        return [{...candidate,worst:Math.max(...times),total:times.reduce((a,b)=>a+b,0),
            difference:Math.max(...times)-Math.min(...times)}];
    }).sort((a,b)=>a.worst-b.worst||a.difference-b.difference||a.total-b.total);
}
export function groupPlan(parent,ctx){
    const state=ctx.ui.groupPlan??={participants:[],candidates:[],votes:{},tasks:[]};
    const display=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'});
    const window=groupIntersection(state.participants);
    card(parent,'共遊空檔',window?display.format(window.start)+' – '+display.format(window.end)+'・'+window.minutes+' 分，尚未扣除各自交通':
        '請新增參與者；沒有交集時不提供活動建議。','lime');
    node('p','本頁資料留在目前工作階段。移動時間是參與者輸入的估計。',parent,'node-note');
    const edit=state.participants.find(row=>row.id===state.edit);
    const {form,finish}=formFor(parent,edit?'更新參與者':'新增參與者',values=>{
        if(values.get('start')>=values.get('end'))throw new Error('結束時間須晚於開始時間');
        const row={id:edit?.id??newId(),...Object.fromEntries(values)};
        state.participants=state.participants.filter(item=>item.id!==row.id).concat(row);
        if(edit){
            for(const candidate of state.candidates)delete candidate.minutes[row.id];
            state.votes={};
        }
        state.edit=null;ctx.redraw();
    });
    field(form,'暱稱','name',{required:true,max:30});
    field(form,'日期','date',{type:'date',value:localDay(),required:true});
    for(const [key,label,value] of [['start','可用開始','10:00'],['end','可用結束','13:00']]){
        field(form,label,key,{type:'time',value,required:true});
    }
    for(const [key,label] of [['origin','出發地'],['destination','目的地'],['interest','探索偏好']]){
        field(form,label,key,{required:key!=='interest'});
    }
    if(edit)for(const item of form.elements){if(item.name&&edit[item.name])item.value=edit[item.name];}
    finish();
    for(const person of state.participants){
        const tile=card(parent,person.name,person.date+' '+person.start+'–'+person.end+'・'+person.origin+' → '+person.destination+(person.interest?'・'+person.interest:''),'cream');
        action(tile,'修改時段',()=>{state.edit=person.id;ctx.redraw();},'node-text');
        action(tile,'移除參與者',()=>{state.participants=state.participants.filter(x=>x.id!==person.id);delete state.votes[person.id];ctx.redraw();},'node-text');
    }
    if(!window)return;
    const {form:cost,finish:add}=formFor(parent,'加入集合點比較',values=>{
        const station=values.get('station');
        const activity=values.get('activity').trim();
        const id=JSON.stringify([station,activity]);
        const minutes=Object.fromEntries(state.participants.map(person=>[person.id,Number(values.get(person.id))]));
        if(Object.values(minutes).some(value=>!Number.isInteger(value)||value<0||value>600))throw new Error('請輸入 0 至 600 分鐘');
        state.candidates=state.candidates.filter(row=>row.id!==id).concat({id,label:stations.find(s=>s.id===station).name+(activity?'・'+activity:''),minutes});
        ctx.redraw();
    });
    field(cost,'集合站點','station',{options:stations.map(row=>[row.id,row.name]),value:stations[0].id});
    field(cost,'活動候選（選填）','activity',{max:90});
    for(const person of state.participants)field(cost,person.name+' 估計移動分鐘',''+person.id,{type:'number',required:true});
    add();
    const ranked=rankMeetingPoints(state.participants,state.candidates);
    for(const candidate of ranked){
        const count=Object.values(state.votes).filter(value=>value===candidate.id).length;
        card(parent,candidate.label,'最久 '+candidate.worst+' 分・差距 '+candidate.difference+' 分・總移動 '+candidate.total+' 分・'+count+' 票','purple');
    }
    if(ranked.length){
        const {form:vote,finish:cast}=formFor(parent,'保存本機投票',values=>{
            state.votes[values.get('who')]=values.get('candidate');ctx.redraw();
        });
        field(vote,'投票人','who',{options:state.participants.map(row=>[row.id,row.name]),value:state.participants[0].id});
        field(vote,'集合點候選','candidate',{options:ranked.map(row=>[row.id,row.label]),value:ranked[0].id});cast();
    }
    const {form:task,finish:addTask}=formFor(parent,'新增共遊任務',values=>{
        const title=values.get('task').trim();if(!title)throw new Error('請輸入任務名稱');
        state.tasks.push({id:newId(),title,participantIds:state.participants.map(p=>p.id),status:'proposed'});ctx.redraw();
    });
    field(task,'共同探索任務','task',{required:true,max:90});addTask();
    for(const item of state.tasks)node('p',item.title+'・草稿（'+item.participantIds.length+' 人）',parent,'node-note');
    const logged=card(parent,'共同探索紀錄','僅儲存本機活動名稱、日期、人數和任務名稱；不附出發地、去向或完整時段。','cream');
    const {form:record,finish:save}=formFor(logged,'保存共同探索紀錄',values=>{
        const title=values.get('title').trim();
        if(!title)throw new Error('請填寫活動名稱');
        ctx.change(d=>d.groupRecords.push({id:newId(),title,date:values.get('date'),people:state.participants.length,
            tasks:state.tasks.map(task=>task.title)}),'共同紀錄已儲存於本機');
    });
    field(record,'活動記錄名稱','title',{required:true,max:90});
    field(record,'共同探索日期','date',{type:'date',value:localDay(),required:true});
    save();
    for(const item of ctx.data.groupRecords){
        node('p',item.date+'・'+item.title+'・'+item.people+' 人',logged);
        action(logged,'刪除共同紀錄 '+item.title,()=>ctx.change(d=>{d.groupRecords=d.groupRecords.filter(row=>row.id!==item.id);},'共同紀錄已刪除'),'node-text');
    }
}
