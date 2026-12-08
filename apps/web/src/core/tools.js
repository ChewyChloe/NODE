import {lensResult} from './lens.js';
import {node,action,field,card} from '../local/ui.js';
import {places,stations,newId,collection,eventsInMonth,localDay} from '../local/domain.js';

export const toolSchema={
    itinerary:{label:'讀取本月行程',private:true},
    preferences:{label:'讀取探索偏好',private:true},
    plan:{label:'查看可探索時間'},
    search:{label:'搜尋站點或景點',arg:'keyword'},
    compare:{label:'比較探索方案'},
    buffer:{label:'修改轉乘多留時間',write:true,arg:'minutes'},
    favorite:{label:'收藏景點',write:true,arg:'place'},
    goal:{label:'設定個人探索任務',write:true,arg:'goal'},
    passport:{label:'查看護照與探索進度',private:true}
};
export function validateTool(name,value,allowPrivate=false){
    if(!Object.hasOwn(toolSchema,name))throw new Error('不支援這項操作');
    const spec=toolSchema[name];
    if(spec.private&&!allowPrivate)throw new Error('請先允許在這一頁讀取本機資料');
    if(spec.arg==='minutes'&&![0,5,10,15,20].includes(value))throw new Error('請選擇 0、5、10、15 或 20 分鐘');
    if(spec.arg==='place'&&!places.some(place=>place.id===value))throw new Error('請選擇已收錄景點');
    if(['keyword','goal'].includes(spec.arg)&&(typeof value!=='string'||!value.trim()||value.trim().length>90))throw new Error('請輸入 1 至 90 字');
    return {name,value,write:spec.write===true};
}
export function dispatchTool(call,env,confirmed=false){
    const {data,change,result}=env;
    const {name,value,write}=validateTool(call.name,call.value,env.allowPrivate);
    if(write&&!confirmed)return {confirm:true};
    if(name==='itinerary')return {rows:eventsInMonth(data.events,localDay().slice(0,7)).map(e=>e.occurrence+' '+e.time+'　'+e.title)};
    if(name==='preferences')return {rows:[...data.profile.interests,'轉乘多留 '+data.profile.buffer+' 分']};
    if(name==='passport')return {rows:[collection(data.visits).size+' 個已打卡站點',data.visits.length+' 筆探索紀錄']};
    if(name==='search')return {rows:[...stations,...places].filter(item=>item.name.includes(value.trim())).map(item=>item.name)};
    if(name==='plan'||name==='compare'){
        const rows=result?.recommendations?.map(plan=>plan.title+'・最多 '+Math.floor(plan.capacitySeconds/60)+' 分')??[];
        return {rows:name==='plan'?rows.slice(0,1):rows,notice:result?.source==='fixture'?'示意班表':result?.status==='unknown'||!result?'尚無完整交通證據':result.reason};
    }
    const committed=change(d=>{
        if(name==='buffer')d.profile.buffer=value;
        if(name==='goal')d.profile.goal=value.trim();
        if(name==='favorite'&&!d.favorites.some(row=>row.place===value))d.favorites.push({id:newId(),place:value,status:'wish'});
    });
    const receipt=saved=>({rows:[saved?'已儲存到本機':'未能儲存，請檢查本機儲存。']});
    return committed instanceof Promise?committed.then(receipt):receipt(committed);
}
export function companionTools(parent,ctx){
    node('p','規則式工具 · 此頁的資料留在裝置。',parent,'node-note');
    const pane=card(parent,'今天想怎麼安排？',null,'purple');
    const consent=field(pane,'允許本頁讀取個人行程、偏好和護照','allowPrivate',{type:'checkbox'});
    const picker=field(pane,'請小旅伴協助','tool',{options:Object.entries(toolSchema).map(([id,s])=>[id,s.label]),value:'itinerary'});
    const args=node('div',null,pane);
    const output=node('div',null,parent,'core-results');
    output.setAttribute('aria-live','polite');
    let input;
    function controls(){
        args.replaceChildren();output.replaceChildren();input=null;
        const key=toolSchema[picker.value].arg;
        if(key==='minutes')input=field(args,'新的轉乘多留時間','minutes',{options:[0,5,10,15,20].map(n=>[n,n+' 分']),value:ctx.data.profile.buffer});
        else if(key==='place')input=field(args,'要收藏的景點','place',{options:places.map(p=>[p.id,p.name]),value:places[0].id});
        else if(key)input=field(args,key==='goal'?'個人探索目標':'關鍵字',key,{max:90});
    }
    async function run(call,confirmed){
        output.replaceChildren();
        try{
            const env={data:ctx.data,result:ctx.ui.lens&&lensResult(ctx.ui.lens,window.nodePlanningContext),allowPrivate:consent.checked,
                change:async fn=>{
                    const saved=await ctx.change(fn,'旅伴已儲存變更');
                    if(saved&&call.name==='buffer'&&ctx.ui.lens)ctx.ui.lens.buffer=call.value;
                    return saved;
                }};
            const response=await dispatchTool(call,env,confirmed);
            const tile=card(output,response.confirm?'確認這次變更':response.notice??toolSchema[call.name].label,null,'lime');
            if(response.confirm){
                const value=call.name==='favorite'?places.find(p=>p.id===call.value).name:call.value+(call.name==='buffer'?' 分鐘':'');
                node('p',String(value),tile);
                action(tile,'確認變更',()=>run(call,true));
                action(tile,'取消',()=>output.replaceChildren(),'node-text');
            } else {
                for(const row of response.rows)node('p',row,tile);
                if(!response.rows.length)node('p','目前沒有符合的結果。',tile);
            }
        }catch(error){node('p',error.message,output,'node-error');}
    }
    picker.addEventListener('change',controls);
    consent.addEventListener('change',()=>output.replaceChildren());
    action(pane,'執行',()=>run({name:picker.value,value:picker.value==='buffer'?Number(input.value):input?.value},false));
    controls();
    action(parent,'開啟時間透鏡',()=>ctx.go('core-lens'),'node-text');
}
