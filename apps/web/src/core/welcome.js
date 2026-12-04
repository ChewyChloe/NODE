import {roleNames,interests,newId} from '../local/domain.js';
import {node,action,field,formFor,card} from '../local/ui.js';

export function welcome(parent,ctx){
    const step=ctx.ui.welcomeStep??0;
    const profile=ctx.data.profile;
    if(step===0){
        card(parent,'在原本的路上，多探索一站','先安排好抵達時間，再看看沿路有沒有值得停留的地方。','lime');
        action(parent,'配置示意工作區',()=>ctx.go('core-demo'),'node-text');
        action(parent,'開始設定',()=>{ctx.ui.welcomeStep=1;ctx.redraw();});
        action(parent,'體驗示意通勤',()=>{
            ctx.ui.lens={demo:true,journeyId:'demo:'+newId(),depart:600,arrive:780,buffer:5};
            ctx.go('core-lens');
        },'node-text');
    }else if(step===1){
        const {form,finish}=formFor(parent,'儲存並繼續',async values=>{
            ctx.ui.welcomeStep=2;
            if(!await ctx.change(d=>Object.assign(d.profile,{
                role:values.get('role'),origin:values.get('origin').trim(),destination:values.get('destination').trim(),
                interests:values.getAll('interest'),buffer:Number(values.get('buffer')),early:Number(values.get('early'))
            }),'設定已儲存'))ctx.ui.welcomeStep=1;
        });
        field(form,'陪伴角色','role',{options:Object.entries(roleNames),value:profile.role});
        field(form,'常用出發地','origin',{value:profile.origin});
        field(form,'常用目的地','destination',{value:profile.destination});
        const group=node('fieldset',null,form,'node-checks');
        node('legend','探索興趣',group);
        for(const value of interests)field(group,value,'interest',{type:'checkbox',value:profile.interests.includes(value)}).value=value;
        field(form,'安全緩衝','buffer',{options:[0,5,10,15,20].map(n=>[String(n),n+' 分鐘']),value:String(profile.buffer)});
        field(form,'提前抵達','early',{options:[...new Set([0,5,10,15,30,60,profile.early??0])].sort((a,b)=>a-b).map(n=>[String(n),n+' 分鐘']),value:String(profile.early??0)});
        finish();
    }else{
        card(parent,'安排下一個行程','新增行程後，首頁會顯示下一件事與目前的空檔。','purple');
        action(parent,'手動建立行程',()=>finishSetup(ctx,'local-calendar'));
        action(parent,'匯入 ICS／課表',()=>finishSetup(ctx,'local-calendar-import'),'node-text');
    }
    if(step>0)action(parent,'上一步',()=>{ctx.ui.welcomeStep=step-1;ctx.redraw();},'node-text');
    action(parent,'稍後再設定',()=>finishSetup(ctx,'home'),'node-text');
}
async function finishSetup(ctx,route){
    if(await ctx.change(d=>{d.profile.welcomeSeen=true;},'首次設定已更新')){
        ctx.ui.welcomeStep=0;
        ctx.go(route);
    }
}
