import {meetingOptions,setMeetingConsent,sharedMeeting} from './meeting.js';
import {sampleScenario} from '../planning/scenario.js';
import {node,action,field,formFor,card,capsuleField,sheetRow,moreFields,openSheet,stationInput} from '../local/ui.js';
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
const stationId=value=>['ncu','中央大學','國立中央大學'].includes(value.trim())?'ncu':stations.find(row=>[row.id,row.name,row.name.replace('車站','')].includes(value.trim()))?.id??null;
export const meetingMembers=rows=>(rows??[]).filter(row=>!["left","withdrawn","blocked"].includes(row.consent))
    .map(row=>({...row,origin:stationId(row.origin),destination:stationId(row.destination),
        modes:(row.mode||"rail,bus").split(","),detour:row.detour===""?Infinity:Number(row.detour??40),
        maxWalkMeters:row.walk?Number(row.walk):null,maxFare:row.fare?Number(row.fare):null}));
export function groupPlan(parent,ctx){
    const demo=ctx.ui.demoWorkspace;
    const key=demo?'demoGroupPlan':'groupPlan';
    const state=ctx.ui[key]??={participants:[],candidates:[],votes:{},tasks:[]};
    const display=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short',timeStyle:'short'});
    const overlap=groupIntersection(state.participants);
    card(parent,'共遊空檔',overlap?display.format(overlap.start)+' – '+display.format(overlap.end)+'・'+overlap.minutes+' 分，尚未扣除各自交通':
        '請新增參與者；沒有交集時不提供活動建議。','lime');
    const edit=state.participants.find(row=>row.id===state.edit);
    const active=state.participants.filter(row=>!['left','withdrawn','blocked'].includes(row.consent));
    const scenario=demo&&sampleScenario(demo.date);
    const handoff=!demo&&navigator.onLine?window.nodePlanningContext:null;
    const now=demo?dayAt(demo.date,'10:00'):Date.now();
    if(demo&&!state.participants.length)action(parent,'載入兩位示意好友',()=>{
        state.participants=['小禾','小岑'].map((name,index)=>({id:'demo-friend-'+index,name,date:demo.date,start:'10:00',
            end:index?'12:55':'13:00',origin:'taipei',destination:'ncu',mode:'rail,bus',detour:'40',consent:'invited'}));
        ctx.redraw();
    });
    const duration=capsuleField(parent,'一起探索多久',[['15','15 分鐘'],['20','20 分鐘'],['30','30 分鐘'],['60','1 小時']],String(state.stayMinutes??20));
    duration.addEventListener('change',()=>{state.stayMinutes=Number(duration.value);state.votes={};ctx.redraw();});
    const proposals=meetingOptions(meetingMembers(active),scenario||handoff?.evidence,{now,demo:!!demo,stayMinutes:state.stayMinutes??20});
    const heading=card(parent,'順路共遊提案',demo?'示意好友與班次':'本機好友邀請 · 未連線分享','lime');
    for(const proposal of proposals){
        const tile=card(heading,proposal.title,display.formatRange(proposal.start,proposal.end)+' · '+(demo?'示意':proposal.source==='scheduled'?'班表':'即時快照'),'cream');
        for(const trip of proposal.trips){
            const person=active.find(row=>row.id===trip.memberId);
            node('p',person.name+' · '+display.format(trip.departure)+' 出發 · '+display.format(trip.leaveBy)+' 前離開 · 繞路 '+Math.ceil(trip.detour)+' 分鐘 · 車資 '+(trip.fare??'待確認')+' · 步行 '+(trip.walkMeters===null?'待確認':trip.walkMeters+' 公尺'),tile);
            action(tile,person.name+' 投這一站',()=>{state.votes[person.id]=proposal.id;ctx.redraw();},'node-text');
        }
        node('p',Object.values(state.votes).filter(value=>value===proposal.id).length+' 票',tile);
        const shared=sharedMeeting(proposal);
        node('p','邀請預覽 · '+(stations.find(row=>row.id===shared.station)?.name??shared.station)+' · '+display.formatRange(shared.startsAt,shared.endsAt),tile,'node-note');
    }
    if(!proposals.length)node('p','待全員接受邀請，並取得雙方均可往返的有效班次',heading,'node-note');
    if(active.length>=2)action(heading,'依目前交通重新規劃',()=>{state.votes={};ctx.redraw();},'node-text');

    const compose=sheetRow(parent,edit?'修改 '+edit.name+' 的時段':'加入一位參與者',{className:'group-compose',subtitle:'暱稱、有空的時段、從哪裡出發',key:'group-compose'});
    if(edit)openSheet(compose);
    const {form,finish}=formFor(compose,edit?'更新參與者':'加入參與者',values=>{
        if(values.get('start')>=values.get('end'))throw new Error('結束時間須晚於開始時間');
        const row={id:edit?.id??newId(),...Object.fromEntries(values),consent:'invited'};
        for(const key of ['detour','walk','fare'])if(row[key]!==''&&(!Number.isFinite(Number(row[key]))||Number(row[key])<0))
            throw new Error('請輸入非負的繞路、步行與預算');
        compose.sheet.close();
        state.participants=state.participants.filter(item=>item.id!==row.id).concat(row);
        if(edit){
            for(const candidate of state.candidates)delete candidate.minutes[row.id];
            state.votes={};
        }
        state.edit=null;ctx.redraw();
    });
    field(form,'暱稱','name',{required:true,max:30});
    field(form,'日期','date',{type:'date',value:localDay(),required:true});
    const availability=node('div',null,form,'group-availability');
    for(const [key,label] of [['start','開始時間'],['end','結束時間']]){
        field(availability,label,key,{type:'time',required:true});
    }
    stationInput(field(form,'出發地','origin',{required:true}));
    stationInput(field(form,'目的地','destination',{required:true}));
    const extra=moreFields(form,'更多（交通方式、繞路、步行、車資）');
    field(extra,'探索偏好','interest');
    field(extra,'交通方式','mode',{options:[['rail,bus','鐵路與公車'],['rail','鐵路'],['bus','公車'],['rail,bus,bike','鐵路、公車與自行車']]});
    field(extra,'最多繞路（分鐘）','detour',{type:'number',value:'40',required:true});
    const walkingOptions=[['','不限步行距離'],['500','不想走太多路（500 公尺）'],
        ['1000','可以走一小段（1 公里）'],['2000','精力充沛（2 公里）']];
    if(edit?.walk&&!walkingOptions.some(([value])=>value===edit.walk)){
        walkingOptions.push([edit.walk,'原設定（'+edit.walk+' 公尺）']);
    }
    field(extra,'步行偏好','walk',{options:walkingOptions});
    field(extra,'車資上限（元，選填）','fare',{type:'number'});
    if(edit)for(const item of form.elements){if(item.name&&edit[item.name])item.value=edit[item.name];}
    finish();
    for(const person of state.participants){
        if(!active.includes(person)){
            card(parent,person.name,({left:'已退出',withdrawn:'已撤回授權',blocked:'已封鎖'})[person.consent],'cream');
            continue;
        }
        const tile=card(parent,person.name,person.date+' '+person.start+'–'+person.end+'・'+person.origin+' → '+person.destination+(person.interest?'・'+person.interest:''),'cream');
        if(person.consent==='invited')action(tile,'接受 '+person.name+' 的本機邀請',()=>{setMeetingConsent(state,person.id,'accepted');ctx.redraw();});
        for(const [status,label] of [['withdrawn','撤回授權'],['left','退出共遊'],['blocked','封鎖']])
            action(tile,label,()=>{setMeetingConsent(state,person.id,status);ctx.redraw();},'node-text');
        action(tile,'檢舉',()=>{
            (state.reports??=[]).push({memberId:person.id,at:Date.now(),status:'local-draft'});
            ctx.redraw();
        },'node-text');
        if(state.reports?.some(report=>report.memberId===person.id))node('p','已建立本機檢舉草稿',tile,'node-note');
        action(tile,'修改時段',()=>{state.edit=person.id;ctx.redraw();},'node-text');
        action(tile,'移除參與者',()=>{state.participants=state.participants.filter(x=>x.id!==person.id);delete state.votes[person.id];ctx.redraw();},'node-text');
    }
    if(!overlap||demo||active.length!==state.participants.length)return;
    node('h3','手動估算',parent);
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
    const {form:task,finish:addTask}=formFor(sheetRow(parent,'新增共遊任務',{subtitle:state.tasks.length?state.tasks.length+' 個任務草稿':''}),'新增共遊任務',values=>{
        const title=values.get('task').trim();if(!title)throw new Error('請輸入任務名稱');
        state.tasks.push({id:newId(),title,participantIds:state.participants.map(p=>p.id),status:'proposed'});ctx.redraw();
    });
    field(task,'共同探索任務','task',{required:true,max:90});addTask();
    for(const item of state.tasks)node('p',item.title+'・草稿（'+item.participantIds.length+' 人）',parent,'node-note');
    const logged=card(parent,'共同探索紀錄','僅儲存本機活動名稱、日期、人數和任務名稱；不附出發地、去向或完整時段。','cream');
    const {form:record,finish:save}=formFor(sheetRow(logged,'保存一筆共同紀錄',{}),'保存共同探索紀錄',values=>{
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
        action(logged,'刪除共同紀錄 '+item.title,()=>ctx.remove(d=>{d.groupRecords=d.groupRecords.filter(row=>row.id!==item.id);},'共同紀錄已刪除'),'node-text');
    }
}
