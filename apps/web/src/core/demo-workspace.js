import {localDay,newId,stationById} from '../local/domain.js';
import {action,card,field,formFor,node} from '../local/ui.js';

export const demoRoutes={
    'taipei-ncu':{origin:'taipei',destination:'ncu',title:'臺北車站 → 中央大學'},
    'taipei-zhongli':{origin:'taipei',destination:'zhongli',title:'臺北車站 → 中壢車站'}
};
const minuteValue=value=>Number(value.slice(0,2))*60+Number(value.slice(3));
const demoKey='node.demo.p8';
export function persistDemo(storage,ui){
    if(!ui.demoWorkspace||!ui.lens?.demo)return;
    const {date,eventTitle,stamp,pictureBook}=ui.demoWorkspace;
    const {origin,destination,depart,arrive,buffer,active,disruption,now,preference,preferredPlace,routeTitle,journeyId}=ui.lens;
    try{storage.setItem(demoKey,JSON.stringify({date,eventTitle,stamp,pictureBook,lens:{
        origin,destination,depart,arrive,buffer,active,disruption,now,preference,preferredPlace,routeTitle,journeyId,date,demo:true
    }}));}catch{/* The current demonstration remains available in memory. */}
}
function readDemo(storage){
    try{
        const value=JSON.parse(storage.getItem(demoKey));
        if(value?.lens?.demo&&typeof value.eventTitle==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value.date)&&
            Number.isFinite(value.lens.depart)&&Number.isFinite(value.lens.arrive))return value;
    }catch{/* A missing or malformed snapshot can be replaced by a fresh demonstration. */}
    return null;
}
export function demoWorkspace(parent,ctx){
    const demo=ctx.ui.demoWorkspace;
    if(demo){
        const panel=card(parent,'展示工作區',demo.eventTitle+' · '+demo.date,'purple');
        node('p','示意探索 '+(demo.stamp?'1':'0')+' 筆・示意印章 '+(demo.stamp?'1':'0')+' 枚',panel);
        const encounter=card(panel,'示意地方偶遇','鶯歌陶藝小展 · 由時間透鏡檢查示意班次及可停留時間','cream');
        action(encounter,'核對小展的停留時間',()=>{
            ctx.ui.lens.preferredPlace='demo-ceramic-exhibit';
            ctx.ui.lens.selected=null;
            ctx.go('core-lens');
        });
        action(panel,'好友共遊',()=>ctx.go('core-group'),'node-text');
        action(panel,'示意旅伴推薦',()=>{
            const reply=card(panel,'綠寶的示意建議','先核對小展的開場時間與回程班次，再決定要不要停留。','pink');
            const art=node('img',null,reply,'demo-art');
            art.src='assets/characters/green_explorer/exploring.png';art.alt='綠寶';
            action(reply,'試算示意活動',()=>{
                ctx.ui.lens.preferredPlace='demo-ceramic-exhibit';
                ctx.ui.lens.selected=null;
                ctx.go('core-lens');
            });
        },'node-text');
        action(panel,'歷史與今照查詢',()=>ctx.go('local-time'),'node-text');
        action(panel,'公益場次官方查詢',()=>ctx.go('local-community'),'node-text');
        action(panel,'返回示意時間透鏡',()=>ctx.go('core-lens'));
        if(demo.stamp){
            const station=stationById(demo.stamp);
            const passport=card(parent,'示意護照',(station?.name??'探索站點')+'定位流程已演練','lime');
            if(demo.stamp==='yingge'){
                const image=node('img',null,passport,'demo-art');
                image.src='assets/stamp-0.png';image.alt='鶯歌示意印章';
            }
            card(parent,'示意任務','首次探索陌生站點 · 完成','pink');
            const city=card(parent,'示意小城市',demo.stamp==='yingge'?'鶯歌陶器已解鎖':'站點回憶已收錄','purple');
            if(demo.stamp==='yingge'){
                const image=node('img',null,city,'demo-art');
                image.src='assets/station-pottery.png';image.alt='示意陶瓷收藏';
            }
            card(parent,'示意旅伴回憶','本次展示完成一趟探索','cream');
            const {form,finish}=formFor(parent,'保存示意繪本',values=>{
                demo.pictureBook=values.get('memo').trim();
                ctx.redraw();
            });
            field(form,'示意旅程心得','memo',{type:'textarea',max:1000,value:demo.pictureBook??'',required:true});
            finish();
            if(demo.pictureBook){
                card(parent,'示意繪本',demo.date+' · '+(station?.name??'探索站點')+' · '+demo.pictureBook,'cream');
                action(parent,'預覽示意分享',()=>card(parent,'示意分享預覽',demo.pictureBook,'pink'));
            }
        }
        action(parent,'離開展示',()=>{
            ctx.ui.lens=demo.previousLens;
            ctx.ui.demoWorkspace=null;ctx.ui.demoGroupPlan=null;
            ctx.go('home');
        });
        action(parent,'重設展示',()=>{ctx.ui.lens=demo.previousLens;ctx.ui.demoWorkspace=null;ctx.ui.demoGroupPlan=null;try{ctx.storage.removeItem(demoKey);}catch{}ctx.redraw();},'node-text');
        return;
    }
    const saved=readDemo(ctx.storage);
    if(saved)action(parent,'恢復上次示意工作區',()=>{
        const {lens,...snapshot}=saved;
        ctx.ui.demoWorkspace={...snapshot,previousLens:ctx.ui.lens};
        ctx.ui.lens={...lens,running:false};
        ctx.redraw();
    });
    const {form,finish}=formFor(parent,'建立示意行程',values=>{
        const route=demoRoutes[values.get('route')];
        const depart=minuteValue(values.get('depart')),arrive=minuteValue(values.get('arrive'));
        if(!route||!(arrive>depart))throw new Error('請選擇路線，抵達須晚於出發');
        const title=values.get('title').trim();
        if(!title)throw new Error('請輸入示意行程名稱');
        ctx.ui.demoWorkspace={previousLens:ctx.ui.lens,date:values.get('day'),eventTitle:title,stamp:null};
        ctx.ui.lens={demo:true,journeyId:'demo:'+newId(),date:values.get('day'),eventTitle:title,
            routeTitle:route.title,origin:route.origin,destination:route.destination,depart,arrive,buffer:5,
            preference:values.get('preference')};
        ctx.go('core-lens');
    });
    field(form,'示意通勤路線','route',{options:Object.entries(demoRoutes).map(([id,route])=>[id,route.title]),value:'taipei-ncu'});
    field(form,'示意日期','day',{type:'date',value:localDay(),required:true});
    field(form,'示意行事曆','title',{value:'下一個行程',max:60,required:true});
    field(form,'出發時間','depart',{type:'time',value:'10:00',required:true});
    field(form,'抵達期限','arrive',{type:'time',value:'13:00',required:true});
    field(form,'探索偏好','preference',{options:[['','不限'],['文化','地方文化'],['散步','散步']]});
    finish();
}
