import {node,field,action,formFor,card,photoData} from '../local/ui.js';
import {localDay,newId} from '../local/domain.js';
import {addReviewedEvents} from './calendar-import.js';

export function filterActivities(items,filter,today,nowTime){
    const date=filter.date||today;
    return items.filter(item=>{
        const start=item.start?.replaceAll('/','-'),end=item.end?.replaceAll('/','-');
        return end>=today&&!(nowTime&&end===today&&item.endTime&&item.endTime<nowTime)&&(!filter.date||(start<=date&&end>=date))&&
            (!filter.time||(item.startTime&&item.endTime&&item.startTime<=filter.time&&item.endTime>=filter.time))&&
            ['category','price','reservation','attendance'].every(key=>!filter[key]||item[key]===filter[key])&&
            !['cancelled','canceled','取消','postponed','延期'].includes(String(item.status).toLowerCase());
    });
}
export function activityFilters(parent,ctx,items,feed){
    const panel=node('div',null,parent,'node-form');
    const result=node('section',null,parent);
    const filters={};
    for(const [key,label,type,values] of [
        ['date','活動日期','date'],['time','活動時間','time'],
        ['category','活動分類',null,['市集','音樂節','展覽','文化活動']],
        ['price','費用',null,['免費','付費']],['reservation','預約',null,['需要','不需要']],
        ['attendance','參與方式',null,['自由進出','完整參與']]
    ]){
        field(panel,label,key,type?{type}:{options:[['','不限'],...values.map(v=>[v,v])]}).addEventListener('input',event=>{
            filters[key]=event.target.value;draw();
        });
    }
    function draw(){
        result.replaceChildren();
        const today=localDay();
        const nowTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(Date.now());
        const rows=filterActivities(items,filters,today,nowTime);
        if(!rows.length)card(result,'目前沒有可列出的活動','資料過期、條件未核實或沒有符合篩選的項目。');
        for(const item of rows){
            const tile=card(result,item.title,[item.venue,item.start+' — '+item.end].filter(Boolean).join(' · '),'purple');
            node('p','時間 '+(item.startTime&&item.endTime?item.startTime+'–'+item.endTime:'未提供')+
                '・費用 '+(item.price??'未知')+'・預約 '+(item.reservation??'未知')+'・'+(item.attendance??'參與方式未知'),tile,'node-note');
            const url=node('a','官方資料來源',tile,'node-text');url.href=feed.sourceURL;
            const chosen=ctx.data.activityFavorites.includes(item.id);
            action(tile,chosen?'取消收藏活動':'收藏活動',()=>ctx.change(data=>{
                data.activityFavorites=chosen?data.activityFavorites.filter(id=>id!==item.id):[...data.activityFavorites,item.id];
            },'活動收藏已更新'),'node-text');
            const schedule=node('details',null,tile);node('summary','加入本機行事曆',schedule);
            const {form,finish}=formFor(schedule,'確認活動時間',values=>{
                const date=values.get('date'),time=values.get('time'),endTime=values.get('endTime');
                if(date<item.start.replaceAll('/','-')||date>item.end.replaceAll('/','-')||date<localDay())throw new Error('請選擇活動仍有效的日期');
                ctx.change(data=>{
                    if(!addReviewedEvents(data,[{title:item.title,date,time,endTime,location:item.venue??'',repeat:'none',until:'',
                        importKey:'activity:'+item.id+'@'+date}]))throw new Error('這筆活動已加入');
                },'活動已加入本機行事曆');
            });
            field(form,'確認日期','date',{type:'date',required:true,value:item.start.replaceAll('/','-')});
            field(form,'確認開始時間','time',{type:'time',required:true,value:item.startTime??''});
            field(form,'確認結束時間','endTime',{type:'time',value:item.endTime??''});finish();
        }
    }
    draw();
}
const draftTypes=['冷門景點','地方故事','商家公告','活動海報','營業資訊修正','主題探索路線','探索心得'];
export function announcementDrafts(parent,ctx){
    const {form,finish}=formFor(parent,'儲存公告草稿',async values=>{
        const photo=await photoData(values.get('photo'));
        ctx.change(data=>{
            data.announcementDrafts.push({id:newId(),title:values.get('title').trim(),
                text:values.get('copy').trim(),source:values.get('source').trim(),confirmed:false,date:values.get('date'),
                place:values.get('place').trim(),type:values.get('type'),visibility:'private',review:'draft',photo:photo??''});
            ctx.ui.announcementText='';
        },'公告草稿已儲存');
    });
    field(form,'公告名稱','title',{required:true});field(form,'公告原文','copy',{type:'textarea',required:true,max:3000,value:ctx.ui.announcementText??''});
    field(form,'草稿類型','type',{options:draftTypes.map(value=>[value,value]),value:'商家公告'});
    field(form,'地點（選填）','place');
    field(form,'資料日期','date',{type:'date',required:true,value:localDay()});
    field(form,'照片（選填）','photo',{type:'file'});
    field(form,'來源網址（選填）','source',{type:'url'});
    node('p','隱私：僅存目前裝置。草稿在正式投稿前須經審查。',form,'node-note');
    finish();
    for(const item of ctx.data.announcementDrafts){
        const tile=card(parent,item.title,item.confirmed?'已由本人核對・僅供本機參考':'未核對・僅本人可見','cream');
        node('p',item.text,tile);
        if(item.type)node('p',item.type+'・'+item.date+(item.place?'・'+item.place:'')+'・未公開',tile,'node-note');
        if(item.photo){const photo=node('img',null,tile,'node-journal-photo');photo.src=item.photo;photo.alt='本機草稿附圖';}
        if(item.source){const link=node('a','公告來源',tile,'node-text');link.href=item.source;}
        if(!item.confirmed)action(tile,'確認已核對原文',()=>ctx.change(d=>{d.announcementDrafts.find(x=>x.id===item.id).confirmed=true;},'已記錄人工核對'));
        action(tile,'刪除草稿',()=>ctx.change(d=>{d.announcementDrafts=d.announcementDrafts.filter(x=>x.id!==item.id);},'草稿已刪除'),'node-text');
    }
}
