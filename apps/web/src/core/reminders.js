import {dayAt,eventsInMonth,localDay,moveMonth} from '../local/domain.js';
import {node,action,field,formFor,card,sheetRow} from '../local/ui.js';

export function remindersFor(data,{now=Date.now(),demo=false,plan}={}){
    const month=localDay(now).slice(0,7);
    const items=[...eventsInMonth(data.events,month),...eventsInMonth(data.events,moveMonth(month,1))]
        .map(row=>({id:row.id+'@'+row.occurrence,at:dayAt(row.occurrence,row.time)-(row.early??data.profile.early??0)*60000,
            title:'行事曆抵達期限：'+row.title,priority:1}));
    for(const route of data.routes){
        for(let n=0;n<7;n++){
            const date=localDay(now+n*86400000);
            if(route.days.includes(new Date(date+'T12:00:00Z').getUTCDay()))items.push({
                id:route.id+'@'+date,at:dayAt(date,route.time),title:'出發：'+route.origin+' → '+route.destination,priority:2
            });
        }
    }
    if(demo&&plan){
        for(const [key,at,title] of [['depart',plan.legs[0]?.depart,'示意出發'],['leave',plan.leaveBy,'示意最晚離開景點']]){
            if(Number.isFinite(at))items.push({id:'demo-'+key,at,title,priority:3,demo:true});
        }
        const transport=plan.legs.filter(leg=>['rail','bus'].includes(leg.mode));
        for(let i=0;i<transport.length;i++){
            const leg=transport[i];
            items.push({id:'demo-alight-'+i,at:leg.arrive,title:'示意下車：'+leg.to,priority:3,demo:true});
            if(i)items.push({id:'demo-transfer-'+i,at:leg.depart,title:'示意乘車／轉乘：'+leg.from,priority:3,demo:true});
        }
    }
    return items.filter(item=>item.at>=now-300000).sort((a,b)=>a.at-b.at||b.priority-a.priority);
}
export function reminderCenter(parent,ctx){
    const prefs=ctx.data.profile.reminders??{muted:false,lead:10,frequency:15};
    const row=node('div',null,parent,'core-segments');
    const pane=node('div',null,parent);
    const notice=node('p','只在此頁前景開啟時檢查提醒。真實下車、轉乘與背景通知尚不可用。',parent,'node-note');
    notice.setAttribute('role','status');
    action(row,'確認瀏覽器通知權限',async()=>{
        if(!globalThis.Notification){notice.textContent='此瀏覽器不支援裝置通知，可以使用頁內提醒。';return;}
        try{notice.textContent=(await Notification.requestPermission())==='granted'?'已允許前景裝置通知。':'裝置通知尚未允許。';}
        catch{notice.textContent='無法請求裝置通知。';}
    },'node-text');
    const plan=ctx.ui.lens?.demo?ctx.ui.lens.active:null;
    const now=Date.now();
    const live=remindersFor(ctx.data,{now}).slice(0,12);
    if(!live.length)card(pane,'沒有即將到來的本機提醒','新增行事曆事件或通勤時間即可在這裡查看。','purple');
    for(const item of live){
        const tile=card(pane,item.title,new Date(item.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),'cream');
        node('p',null,tile,'node-note').dataset.countdown=String(item.at);
    }
    if(plan){
        const sample=card(pane,'行程守護提醒架構','示意・與隔離的模擬旅程連動','purple');
        const demoNow=ctx.ui.lens.now??plan.visitStarts;
        for(const item of remindersFor(ctx.data,{now:demoNow,demo:true,plan}).filter(item=>item.demo)){
            node('p',item.title+'・剩餘 '+Math.ceil(Math.max(0,item.at-demoNow)/60000)+' 分',sample);
        }
    }
    let tick;
    async function update(){
        if(!pane.isConnected){clearInterval(tick);return;}
        for(const item of pane.querySelectorAll('[data-countdown]')){
            const seconds=Math.ceil((Number(item.dataset.countdown)-Date.now())/1000);
            item.textContent=seconds<=0?'已到提醒時間':Math.floor(seconds/60)+' 分 '+seconds%60+' 秒';
        }
        if(document.hidden||prefs.muted||!ctx.data.profile.notices)return;
        const due=live.filter(item=>item.at>=Date.now()-60000&&item.at-Date.now()<=prefs.lead*60000)
            .sort((a,b)=>b.priority-a.priority||a.at-b.at)
            .find(item=>!ctx.data.reminderHistory.some(row=>row.id===item.id));
        if(!due||ctx.data.reminderHistory.some(row=>Date.now()-row.at<prefs.frequency*60000))return;
        clearInterval(tick);
        const committed=await ctx.change(draft=>{draft.reminderHistory=[...draft.reminderHistory.slice(-99),{id:due.id,title:due.title,at:Date.now()}];},due.title);
        if(committed&&globalThis.Notification?.permission==='granted'){
            try{new Notification('節點行程提醒',{body:due.title});}catch{/* Some mobile browsers only permit a service-worker notification. */}
        }
    }
    tick=setInterval(update,1000);
    queueMicrotask(update);
    const optionalPaused=ctx.data.profile.companionPrompt?.paused===true;
    action(parent,optionalPaused?'恢復首頁探索提示':'暫停首頁探索提示',()=>ctx.change(draft=>{
        draft.profile.companionPrompt={...draft.profile.companionPrompt,paused:!optionalPaused};
    },optionalPaused?'已恢復首頁探索提示':'已暫停首頁探索提示'),'node-text');
    const {form,finish}=formFor(parent,'儲存提醒設定',values=>{
        ctx.change(d=>{d.profile.reminders={muted:values.has('muted'),lead:Number(values.get('lead')),frequency:Number(values.get('frequency'))};},'提醒設定已儲存');
    });
    field(form,'暫時靜音','muted',{type:'checkbox',value:prefs.muted});
    for(const [name,label] of [['lead','提前多久提醒'],['frequency','提醒最短間隔']]){
        field(form,label,name,{options:[0,5,10,15,30,60].map(n=>[n,n+' 分鐘']),value:prefs[name]});
    }
    finish();
    const history=sheetRow(parent,'本機提醒歷史',{subtitle:ctx.data.reminderHistory.length+' 則'});
    for(const item of [...ctx.data.reminderHistory].reverse()){
        const line=node('p',item.title+'・'+new Date(item.at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),history);
        if(item.journeyId&&item.read===false)action(line,'標為已讀',()=>ctx.change(data=>{
            const row=data.reminderHistory.find(entry=>entry.id===item.id);
            if(row)row.read=true;
        },'已標為已讀'),'node-text');
    }
}
