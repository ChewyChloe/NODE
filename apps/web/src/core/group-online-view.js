import {node,action,field,formFor,card,sheetRow} from '../local/ui.js';
import {localDay,newId} from '../local/domain.js';
import {glyph} from './place-ui.js';
import {GROUP_LIMITS,MEETING_STATIONS} from './group-rules.js';
import {dropInvite,forgetGroup,groupRequest,inviteLink,myGroups,pendingInvite,saveGroup,sharedTime,suggestedTime} from './group-online.js';
import {groupPlan} from './group-plan.js';

const EVERY=15000;
const dayName=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',weekday:'short'});
const day=date=>dayName.format(Date.parse(date+'T12:00:00+08:00'));
const stationName=id=>MEETING_STATIONS.find(row=>row[0]===id)?.[1]??'未知地點';
const length=minutes=>minutes<60?minutes+' 分鐘':Math.floor(minutes/60)+' 小時'+(minutes%60?' '+minutes%60+' 分':'');
const PRIVACY='朋友只看得到你的暱稱、時段和投票';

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
        note.textContent=free.avoided?'已避開這天的 '+free.avoided+' 個行程':'';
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
    const {form,finish}=formFor(parent,'建立',async data=>{
        const made=await groupRequest('',{method:'POST',body:{...values(data),title:data.get('title').trim(),date:data.get('date')}});
        saveGroup({id:made.group.id,key:made.key,invite:made.invite,title:made.group.title,date:made.group.date});
        await closed(parent);
        ctx.ui.groupOpen=made.group.id;ctx.redraw();
    });
    field(form,'名稱（選填）','title',{max:GROUP_LIMITS.title});
    const date=field(form,'哪一天','date',{type:'date',value:localDay(),required:true});
    field(form,'暱稱','name',{required:true,max:GROUP_LIMITS.name,value:nickname(ctx)});
    const fill=timeFields(form,ctx,date.value);
    date.addEventListener('change',()=>fill(date.value));
    node('p',PRIVACY,form,'node-note');
    finish();
}

function joinCard(parent,ctx,pending){
    const box=card(parent,'共遊邀請',null,'lime');
    const title=box.querySelector('h3');
    const status=node('p','讀取中…',box);status.setAttribute('role','status');
    const leave=()=>{dropInvite();ctx.redraw();};
    groupRequest('/'+pending.id+'/preview',{method:'POST',body:{invite:pending.invite}}).then(trip=>{
        if(!box.isConnected)return;
        title.textContent=trip.host+' 邀你一起探索';
        status.textContent=trip.title+'・'+day(trip.date)+'・'+trip.count+' 人';
        const {form,finish}=formFor(box,'加入',async data=>{
            const joined=await groupRequest('/'+pending.id+'/join',{method:'POST',body:{invite:pending.invite,...values(data)}});
            saveGroup({id:joined.group.id,key:joined.key,title:joined.group.title,date:joined.group.date});
            dropInvite();ctx.ui.groupOpen=joined.group.id;ctx.redraw();
        });
        field(form,'暱稱','name',{required:true,max:GROUP_LIMITS.name,value:nickname(ctx)});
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
    const text='一起去「'+mine.title+'」（'+day(mine.date)+'），點連結加入';
    if(navigator.share){
        try{await navigator.share({title:'節點 NODE 共遊邀請',text,url});return '';}
        catch(error){if(error.name==='AbortError')return '';}
    }
    try{await navigator.clipboard.writeText(text+'\n'+url);return '已複製連結';}
    catch{return url;}
}

const initial=name=>[...name][0]??'?';
function row(list,name,{sub='',side='',mine=false}={}){
    const item=node('div',null,list,'trip-row');
    node('span',initial(name),item,'trip-face'+(mine?' is-me':'')).setAttribute('aria-hidden','true');
    const text=node('span',null,item,'trip-row-text');
    node('strong',name,text);
    if(sub)node('small',sub,text);
    if(side)node('span',side,item,'trip-time');
    return item;
}

function openTrip(parent,ctx,mine){
    const status=node('p','',parent,'node-note');status.setAttribute('role','status');status.hidden=true;
    const content=node('div',null,parent,'group-trip');
    let shown='',timer;
    const say=text=>{status.textContent=text;status.hidden=!text;};
    const call=(path,method,body)=>groupRequest('/'+mine.id+path,{method,body,key:mine.key});
    const run=async work=>{try{const next=await work();if(next?.members)draw(next);else return next;}catch(error){fail(error);}};
    const back=()=>{ctx.ui.groupOpen=null;ctx.redraw();};
    function gone(){clearInterval(timer);forgetGroup(mine.id);back();}
    function fail(error){
        if(!parent.isConnected)return;
        if(error.status===403||error.reason==='gone'){
            clearInterval(timer);content.replaceChildren();
            say(error.status===403?'你已不在這個共遊裡':'這個共遊已結束');
            action(content,'從列表移除',gone);
            return;
        }
        say(error.message);
        if(!shown&&!content.childElementCount)action(content,'再試一次',()=>{content.replaceChildren();load();});
    }
    function draw(trip){
        const mark=JSON.stringify(trip);
        say('');
        if(mark===shown||!parent.isConnected)return;
        shown=mark;content.replaceChildren();
        const me=trip.members.find(person=>person.id===trip.me);
        const shared=sharedTime(trip.members);
        const top=node('article',null,content,'node-card lime trip-hero');
        node('p',day(trip.date),top,'trip-date');
        node('h3',trip.title,top);
        node('p',trip.members.length<2?'等朋友加入':shared?shared.start+'–'+shared.end:'時間對不上',top,'trip-when');
        if(trip.members.length>1)node('p',shared?'大家都有空・'+length(shared.minutes):'請朋友調整時段',top,'group-shared');
        if(trip.owner)action(top,'邀請朋友',async()=>say(await shareInvite(ctx,mine)),'node-action is-wide');

        node('h3','成員 '+trip.members.length+'/'+GROUP_LIMITS.members,content);
        const people=node('div',null,content,'node-card trip-list');
        for(const person of trip.members){
            if(person.id===trip.me)continue;
            const item=row(people,person.name,{sub:person.owner?'發起人':'',side:person.start+'–'+person.end});
            if(trip.owner)action(item,'移除',()=>{
                if(confirm('把 '+person.name+' 移出共遊？邀請連結會一起換新'))run(async()=>{
                    const next=await call('/members/'+person.id,'DELETE');
                    mine={...mine,invite:next.invite};saveGroup(mine);return next.group;
                });
            },'trip-small').setAttribute('aria-label','移除 '+person.name);
        }
        const edit=sheetRow(people,'我的暱稱和時段',{key:'group-me'});
        const mineRow=edit.sheet.previousElementSibling;
        mineRow.className='trip-row is-button';mineRow.replaceChildren();
        mineRow.setAttribute('aria-label','修改我的暱稱和時段，'+me.name+'，'+me.start+'–'+me.end);
        const filled=row(null,me.name,{sub:trip.owner?'你・發起人':'你',side:me.start+'–'+me.end,mine:true});
        mineRow.append(...filled.childNodes);mineRow.insertAdjacentHTML('beforeend',glyph('chevron'));
        people.prepend(mineRow);
        const {form,finish}=formFor(edit,'儲存',async data=>{
            const next=await call('/me','PUT',values(data));
            await closed(edit);draw(next);
        });
        field(form,'暱稱','name',{required:true,max:GROUP_LIMITS.name,value:me.name});
        timeFields(form,ctx,trip.date,me);finish();

        node('h3','集合地點',content);
        const places=node('div',null,content,'node-card trip-list');
        const votes=id=>trip.members.filter(person=>person.vote===id);
        const most=Math.max(0,...trip.options.map(option=>votes(option.id).length));
        for(const option of trip.options){
            const who=votes(option.id),mineVote=me.vote===option.id,name=stationName(option.station);
            const item=node('div',null,places,'trip-row'+(most&&who.length===most?' is-top':''));
            const text=node('span',null,item,'trip-row-text');
            node('strong',name,text);
            const detail=[option.note,who.map(person=>person.name).join('、')].filter(Boolean).join('・');
            if(detail)node('small',detail,text);
            if(option.canRemove&&!who.length)action(item,'刪除',()=>run(()=>call('/options/'+option.id,'DELETE')),'trip-small').setAttribute('aria-label','刪除 '+name);
            const vote=action(item,who.length+' 票',()=>run(()=>call('/vote','PUT',{option:mineVote?null:option.id})),'trip-vote');
            vote.setAttribute('aria-pressed',String(mineVote));
            vote.setAttribute('aria-label',(mineVote?'取消投給 ':'投給 ')+name+'，目前 '+who.length+' 票');
        }
        const add=sheetRow(places,'提議地點',{key:'group-option'});
        const addRow=add.sheet.previousElementSibling;
        addRow.className='trip-row is-button is-add';addRow.replaceChildren();
        addRow.insertAdjacentHTML('beforeend',glyph('plus'));node('strong','提議地點',addRow);
        const {form:option,finish:addOption}=formFor(add,'加入',async data=>{
            const next=await call('/options','POST',{station:data.get('station'),note:data.get('note').trim()});
            await closed(add);draw(next);
        });
        field(option,'車站','station',{options:MEETING_STATIONS,value:'taoyuan'});
        field(option,'想去哪裡（選填）','note',{max:GROUP_LIMITS.note});addOption();

        const pick=trip.options.filter(item=>votes(item.id).length===most);
        if(shared&&most&&pick.length===1&&!ctx.data.events.some(event=>event.importKey==='group:'+trip.id))
            action(content,'加進我的行事曆',()=>ctx.change(data=>{data.events.push({id:newId(),title:trip.title,date:trip.date,time:shared.start,endTime:shared.end,
                location:stationName(pick[0].station),repeat:'none',until:'',importKey:'group:'+trip.id});},'已加進行事曆'),'node-action is-wide');
        const more=node('div',null,content,'trip-more');
        action(more,'全部共遊',back,'trip-small');
        if(trip.owner)action(more,'換邀請連結',()=>{
            if(confirm('換新後，舊連結就不能加入了'))run(async()=>{
                const {invite}=await call('/invite','POST');
                mine={...mine,invite};saveGroup(mine);say('已換新連結');
            });
        },'trip-small');
        action(more,trip.owner?'刪除共遊':'退出',()=>{
            if(confirm(trip.owner?'所有人的時段和投票都會刪除，無法復原':'確定退出？你的時段和投票會刪除'))
                run(async()=>{await call('/me','DELETE');gone();});
        },'trip-small is-danger');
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
    const create=sheetRow(root,'建立共遊',{key:'group-create'});
    const start=create.sheet.previousElementSibling;
    start.className='node-action is-wide';start.replaceChildren();start.textContent='建立共遊';
    createForm(create,ctx);
    if(groups.length){
        const list=node('div',null,root,'node-card trip-list');
        for(const item of groups.toSorted((a,b)=>a.date.localeCompare(b.date))){
            const open=action(list,'',()=>{ctx.ui.groupOpen=item.id;ctx.redraw();},'trip-row is-button');
            const text=node('span',null,open,'trip-row-text');
            node('strong',item.title,text);node('small',day(item.date),text);
            open.insertAdjacentHTML('beforeend',glyph('chevron'));
        }
    }else node('p','還沒有共遊',root,'trip-empty');
    action(node('div',null,root,'trip-more'),'不連線，在這支手機試排',()=>ctx.go('core-group-local'),'trip-small');
}
