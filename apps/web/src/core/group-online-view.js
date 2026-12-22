import {node,action,field,formFor,card,sheetRow} from '../local/ui.js';
import {localDay,newId} from '../local/domain.js';
import {linkRow} from './place-ui.js';
import {GROUP_LIMITS,MEETING_STATIONS} from './group-rules.js';
import {dropInvite,forgetGroup,groupRequest,inviteLink,myGroups,pendingInvite,saveGroup,sharedTime,suggestedTime} from './group-online.js';
import {groupPlan} from './group-plan.js';

const EVERY=15000;
const dayName=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',weekday:'short'});
const day=date=>dayName.format(Date.parse(date+'T12:00:00+08:00'));
const stationName=id=>MEETING_STATIONS.find(row=>row[0]===id)?.[1]??'未知地點';
const length=minutes=>minutes<60?minutes+' 分鐘':Math.floor(minutes/60)+' 小時'+(minutes%60?' '+minutes%60+' 分':'');
const PRIVACY='朋友會看到你的暱稱、有空的時段和投票，看不到你的行程、位置和出發地。共遊日期過後 7 天自動刪除。';

/** The sheet has to be gone before the page is redrawn, or it would be opened again. */
const closed=({sheet})=>new Promise(done=>{
    if(!sheet.open){done();return;}
    sheet.addEventListener('close',done,{once:true});sheet.close();
});

function timeFields(form,ctx,date,mine){
    const pair=node('div',null,form,'group-availability');
    const start=field(pair,'有空從','start',{type:'time',required:true}),end=field(pair,'到','end',{type:'time',required:true});
    const note=node('p','',form,'node-note');
    let touched=Boolean(mine);
    const fill=value=>{
        if(touched||!/^\d{4}-\d\d-\d\d$/.test(value))return;
        const free=suggestedTime(ctx.data.events,value);
        start.value=free.start;end.value=free.end;
        note.textContent=free.avoided?'已避開你這天的 '+free.avoided+' 個行程，可以再調整。':'';
        note.hidden=!note.textContent;
    };
    if(mine){start.value=mine.start;end.value=mine.end;}
    note.hidden=true;
    fill(date);
    for(const input of [start,end])input.addEventListener('change',()=>{touched=true;});
    return fill;
}
const values=form=>({name:form.get('name').trim(),start:form.get('start'),end:form.get('end')});
const nickname=ctx=>(ctx.data.profile.name??'').slice(0,GROUP_LIMITS.name);

function createForm(parent,ctx){
    const {form,finish}=formFor(parent,'建立並取得邀請連結',async data=>{
        const made=await groupRequest('',{method:'POST',body:{...values(data),title:data.get('title').trim(),date:data.get('date')}});
        saveGroup({id:made.group.id,key:made.key,invite:made.invite,title:made.group.title,date:made.group.date});
        await closed(parent);
        ctx.ui.groupOpen=made.group.id;ctx.redraw();
    });
    field(form,'共遊名稱（選填）','title',{max:GROUP_LIMITS.title});
    const date=field(form,'哪一天','date',{type:'date',value:localDay(),required:true});
    field(form,'你的暱稱','name',{required:true,max:GROUP_LIMITS.name,value:nickname(ctx)});
    const fill=timeFields(form,ctx,date.value);
    date.addEventListener('change',()=>fill(date.value));
    node('p',PRIVACY,form,'node-note');
    finish();
}

function joinCard(parent,ctx,pending){
    const box=card(parent,'朋友的共遊邀請',null,'lime');
    const status=node('p','正在讀取邀請…',box);status.setAttribute('role','status');
    const leave=()=>{dropInvite();ctx.redraw();};
    groupRequest('/'+pending.id+'/preview',{method:'POST',body:{invite:pending.invite}}).then(trip=>{
        if(!box.isConnected)return;
        status.textContent=trip.host+' 邀你一起規劃「'+trip.title+'」・'+day(trip.date)+'・目前 '+trip.count+' 人';
        const {form,finish}=formFor(box,'同意並加入',async data=>{
            const joined=await groupRequest('/'+pending.id+'/join',{method:'POST',body:{invite:pending.invite,...values(data)}});
            saveGroup({id:joined.group.id,key:joined.key,title:joined.group.title,date:joined.group.date});
            dropInvite();ctx.ui.groupOpen=joined.group.id;ctx.redraw();
        });
        field(form,'你的暱稱','name',{required:true,max:GROUP_LIMITS.name,value:nickname(ctx)});
        timeFields(form,ctx,trip.date);
        node('p',PRIVACY,form,'node-note');
        finish();
        action(box,'不加入',leave,'node-text');
    }).catch(error=>{
        if(!box.isConnected)return;
        status.textContent=error.message;
        if(error.reason!=='gone')action(box,'再試一次',()=>ctx.redraw());
        action(box,'關閉邀請',leave,'node-text');
    });
}

async function shareInvite(ctx,mine){
    const url=inviteLink(mine.id,mine.invite);
    const text='一起規劃「'+mine.title+'」（'+day(mine.date)+'）。打開連結就能加入，不用登入。';
    if(navigator.share){
        try{await navigator.share({title:'節點 NODE 共遊邀請',text,url});return '';}
        catch(error){if(error.name==='AbortError')return '';}
    }
    try{await navigator.clipboard.writeText(text+'\n'+url);return '已複製邀請連結，貼給朋友就可以了。';}
    catch{return '無法自動複製，請長按這個連結：'+url;}
}

function openTrip(parent,ctx,mine){
    action(parent,'回到共遊列表',()=>{ctx.ui.groupOpen=null;ctx.redraw();},'node-text');
    const status=node('p','正在讀取…',parent,'node-note');status.setAttribute('role','status');
    const content=node('div',null,parent,'group-trip');
    let shown='',timer;
    const say=text=>{status.textContent=text;status.hidden=!text;};
    const call=(path,method,body)=>groupRequest('/'+mine.id+path,{method,body,key:mine.key});
    const run=async work=>{try{const next=await work();if(next?.members)draw(next);else return next;}catch(error){fail(error);}};
    function gone(){clearInterval(timer);forgetGroup(mine.id);ctx.ui.groupOpen=null;ctx.redraw();}
    function fail(error){
        if(!parent.isConnected)return;
        if(error.status===403||error.reason==='gone'){
            clearInterval(timer);content.replaceChildren();
            say(error.status===403?'你已不在這個共遊裡。':'這個共遊已經結束或被發起人刪除。');
            action(content,'從列表移除',gone);
            return;
        }
        say(error.message+(shown?'下面是上次取得的內容。':''));
        if(!shown&&!content.childElementCount)action(content,'再試一次',()=>{content.replaceChildren();load();});
    }
    function draw(trip){
        const mark=JSON.stringify(trip);
        say('');
        if(mark===shown||!parent.isConnected)return;
        shown=mark;content.replaceChildren();
        const me=trip.members.find(row=>row.id===trip.me);
        const shared=sharedTime(trip.members);
        const top=card(content,trip.title,day(trip.date),'lime');
        node('p',trip.members.length<2?'還沒有朋友加入。把邀請連結傳給朋友吧。':shared?'大家都有空：'+shared.start+'–'+shared.end+'（'+length(shared.minutes)+'），還沒扣掉各自的交通時間':
            '目前沒有大家都有空的時間，可以請朋友調整時段。',top,'group-shared');
        if(trip.owner){
            action(top,'邀請朋友',async()=>say(await shareInvite(ctx,mine)));
            action(top,'換新的邀請連結（舊的會失效）',()=>run(async()=>{
                const {invite}=await call('/invite','POST');
                mine={...mine,invite};saveGroup(mine);say('已換新連結，舊連結不能再加入。');
            }),'node-text');
        }
        node('h3','成員',content);
        for(const person of trip.members){
            const row=card(content,person.name+(person.id===trip.me?'（你）':''),person.start+'–'+person.end+' 有空'+(person.owner?'・發起人':''),'cream');
            if(trip.owner&&person.id!==trip.me)action(row,'移除 '+person.name,()=>{
                if(confirm('要把 '+person.name+' 移出共遊嗎？舊的邀請連結也會失效。'))run(async()=>{
                    const next=await call('/members/'+person.id,'DELETE');
                    mine={...mine,invite:next.invite};saveGroup(mine);return next.group;
                });
            },'node-text');
        }
        const edit=sheetRow(content,'修改我的暱稱和時段',{subtitle:me.start+'–'+me.end,key:'group-me'});
        const {form,finish}=formFor(edit,'儲存',async data=>{
            const next=await call('/me','PUT',values(data));
            await closed(edit);draw(next);
        });
        field(form,'你的暱稱','name',{required:true,max:GROUP_LIMITS.name,value:me.name});
        timeFields(form,ctx,trip.date,me);finish();

        node('h3','在哪裡集合',content);
        if(!trip.options.length)node('p','還沒有候選地點，先提一個吧。',content,'node-note');
        const votes=id=>trip.members.filter(row=>row.vote===id);
        const most=Math.max(0,...trip.options.map(row=>votes(row.id).length));
        for(const option of trip.options){
            const who=votes(option.id),mineVote=me.vote===option.id;
            const box=card(content,stationName(option.station),option.note,most&&who.length===most?'purple':'cream');
            node('p',who.length?who.length+' 票：'+who.map(row=>row.name).join('、'):'還沒有人投票',box);
            const vote=action(box,mineVote?'取消我的票':'投這裡',()=>run(()=>call('/vote','PUT',{option:mineVote?null:option.id})),mineVote?'node-text':'node-action');
            vote.setAttribute('aria-label',(mineVote?'取消投給 ':'投給 ')+stationName(option.station));
            if(option.canRemove)action(box,'刪除這個地點',()=>run(()=>call('/options/'+option.id,'DELETE')),'node-text');
        }
        const add=sheetRow(content,'提議集合地點',{subtitle:'車站，加上想去的地方',key:'group-option'});
        const {form:option,finish:addOption}=formFor(add,'加入候選',async data=>{
            const next=await call('/options','POST',{station:data.get('station'),note:data.get('note').trim()});
            await closed(add);draw(next);
        });
        field(option,'集合站點','station',{options:MEETING_STATIONS,value:'taoyuan'});
        field(option,'想去哪裡（選填）','note',{max:GROUP_LIMITS.note});addOption();

        const pick=trip.options.filter(row=>votes(row.id).length===most);
        if(shared&&most&&pick.length===1&&!ctx.data.events.some(row=>row.importKey==='group:'+trip.id))
            action(content,'把集合時間加進我的行事曆',()=>ctx.change(data=>{data.events.push({id:newId(),title:trip.title,date:trip.date,time:shared.start,endTime:shared.end,
                location:stationName(pick[0].station),repeat:'none',until:'',importKey:'group:'+trip.id});},'已加進行事曆'));
        action(content,trip.owner?'結束並刪除這個共遊':'退出共遊',()=>{
            if(confirm(trip.owner?'所有人的時段和投票都會刪除，無法復原。確定嗎？':'你的暱稱、時段和投票會刪除。確定要退出嗎？'))
                run(async()=>{await call('/me','DELETE');gone();});
        },'node-text');
    }
    const load=()=>call('','GET').then(draw,fail);
    load();
    timer=setInterval(()=>{
        if(!parent.isConnected){clearInterval(timer);return;}
        if(!document.hidden&&!document.querySelector('dialog[open]'))load();
    },EVERY);
}

export function groupOnline(parent,ctx){
    if(ctx.ui.demoWorkspace){groupPlan(parent,ctx);return;}
    const root=node('div',null,parent,'group-online');
    const pending=pendingInvite();
    if(pending){
        // Opening the link again on a phone that already joined goes straight to the trip.
        if(myGroups().some(row=>row.id===pending.id)){dropInvite();ctx.ui.groupOpen=pending.id;}
        else{joinCard(root,ctx,pending);return;}
    }
    const groups=myGroups(),open=groups.find(row=>row.id===ctx.ui.groupOpen);
    if(open){openTrip(root,ctx,open);return;}
    const intro=card(root,'揪朋友一起探索','建立共遊後，把連結傳給朋友。朋友點開就能加入，不用登入，也不用安裝。','lime');
    createForm(sheetRow(intro,'建立共遊',{subtitle:'選日期和你有空的時段',key:'group-create'}),ctx);
    if(groups.length)node('h3','我的共遊',root);
    for(const row of groups.toSorted((a,b)=>a.date.localeCompare(b.date)))
        linkRow(root,row.title,day(row.date),()=>{ctx.ui.groupOpen=row.id;ctx.redraw();});
    if(groups.length)node('p','共遊記在這個瀏覽器裡。換手機或清除網站資料後，需要用邀請連結重新加入。',root,'node-note');
    linkRow(root,'只在這支手機試排','不連線，自己輸入每個人的時段',()=>ctx.go('core-group-local'));
}
