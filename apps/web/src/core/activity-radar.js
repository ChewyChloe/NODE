import {activityMark} from './activity-mark.js';
import {icon} from '../icons.js';
import {eventTime,localEncounters,normalizeActivities} from './local-intelligence.js';
import {calendarWindow} from './calendar-import.js';
import {advisoryCopy,advisoryFor} from './place-intelligence.js';
import {loadActivities,loadPlaceData} from '../repository.js';
import {node,field,action,formFor,card,photoData,capsuleField,sheetRow,moreFields} from '../local/ui.js';
import {PlaceThumbnail,VerificationBadge,Sheet,glyph,linkRow,pills,pageTop} from './place-ui.js';
import {localDay,newId,stations} from '../local/domain.js';
import {addReviewedEvents} from './calendar-import.js';
import {aiPanel,aiRequest,runAi} from './ai.js';

export function filterActivities(items,filter,today,nowTime){
    const date=filter.date||today;
    return items.filter(item=>{
        const start=item.start?.replaceAll('/','-'),end=item.end?.replaceAll('/','-');
        return end>=today&&!(nowTime&&end===today&&item.endTime&&item.endTime<nowTime)&&(!filter.date||(start<=date&&end>=date))&&
            (!filter.time||eventTime({...item,start,end},Date.parse(date+'T'+filter.time+':00+08:00')).state==='open')&&
            ['category','price','reservation','attendance'].every(key=>!filter[key]||item[key]===filter[key])&&
            !['cancelled','canceled','取消','postponed','延期'].includes(String(item.status).toLowerCase());
    });
}
const CATEGORY_PILLS=[['全部','',''],['展覽','展覽',''],['市集','市集',''],['音樂','音樂節',''],['免費','','免費']];
const activityArt=item=>/陶|泥塑/.test(item.title)
    ? 'assets/activity-pottery_workshop_'+(/泥塑/.test(item.title)?'v2':'v1')+'.webp'
    : item.category==='市集'?'assets/activity-local_market_v1.webp':'assets/activity-urban_street_v1.webp';
const statusText={open:'來源時段涵蓋目前時間',upcoming:'尚未開始',unknown:'時段未確認'};

/** Straight-line distance from an activity's provider coordinates to the nearest NODE station, or null. */
export function nearestStationText(item){
    if(!Number.isFinite(item?.lat)||!Number.isFinite(item?.lon))return null;
    const rad=Math.PI/180;
    const near=stations.map(row=>{
        const a=Math.sin((item.lat-row.lat)*rad/2)**2+Math.cos(item.lat*rad)*Math.cos(row.lat*rad)*Math.sin((item.lon-row.lon)*rad/2)**2;
        return {row,m:6371000*2*Math.asin(Math.sqrt(Math.min(a,1)))};
    }).sort((a,b)=>a.m-b.m)[0];
    return near.row.name+'直線約 '+(near.m<1000?Math.round(near.m/10)*10+' 公尺':(near.m/1000).toFixed(1)+' 公里');
}
/** Facts an activity card may show: only what the source says, the rest named as not provided. */
export function activityFacts(item){
    const time=item.startTime&&item.endTime?item.startTime+'–'+item.endTime:null;
    const price=item.price&&item.price!=='未知'?item.price:null;
    return [
        {icon:'pin',label:'地點',value:item.venue||null,pending:'場館待核對'},
        {icon:'cal',label:'日期',value:item.start&&item.end?(item.start===item.end?item.start:item.start+' — '+item.end):null,pending:'日期待確認'},
        {icon:'clock',label:'時間',value:time,pending:'時段待確認'},
        {icon:'bag',label:'費用',value:price,pending:'費用未提供'},
        {icon:'walk',label:'離車站',value:nearestStationText(item),pending:'活動座標未提供'},
        {icon:'task',label:'預約',value:item.reservation?'需預約（見活動網站）':null,pending:'是否需預約未提供'}
    ].map(fact=>({...fact,confirmed:Boolean(fact.value),text:fact.value??fact.pending}));
}

export function activityFilters(parent,ctx,items,feed,{filterButton}={}){
    const filters=ctx.ui.activityFilter??={};
    const pillHost=node('div',null,parent,'activity-pill-host');
    const panel=Sheet(parent,ctx,{key:'activity-filters',title:'活動篩選',done:'完成'});
    if(filterButton)filterButton.addEventListener('click',panel.open);
    const encounters=sheetRow(parent,'地方偶遇',{className:'activity-encounters',subtitle:'順路可停留的活動'});
    encounters.row.hidden=true;
    const resultsHead=node('h3','沿線活動',parent,'activity-list-heading');
    const reset=action(parent,'查看全部活動',()=>{ctx.ui.activityId=null;draw();},'place-pill activity-reset');
    const result=node('section',null,parent,'place-list activity-list');
    result.setAttribute('aria-live','polite');
    let availableOrder=[];
    const results=node('div',null,encounters);
    const notes=()=>ctx.data.announcementDrafts??[];
    loadPlaceData().then(catalog=>{
        if(!encounters.isConnected)return;
        const current=window.nodePlanningContext;
        const next=calendarWindow(ctx.data)?.deadline;
        const handoff=current?.request&&Number.isFinite(next)?{...current,request:{...current.request,
            arriveBy:Math.min(current.request.arriveBy,next)}}:current;
        const eligible=ctx.ui.demoWorkspace?[]:localEncounters({feed,catalog,handoff,online:navigator.onLine,
            notices:notes(),interests:ctx.data.profile.interests,
            stationIds:ctx.ui.placeStation?[ctx.ui.placeStation]:[...catalog.rail,...catalog.bus].map(row=>row.id)});
        if(!eligible.length)return;
        encounters.row.hidden=false;
        availableOrder=eligible.map(row=>row.event.id);
        draw();
        const clock=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
        for(const option of eligible.slice(0,6)){
            const row=card(results,option.event.title,option.place.name,'cream');
            if(option.plan){
                const {plan}=option;
                node('p',(option.state==='scheduled'?'班表推估':'依有效交通資料試算')+
                    '・可停留 '+Math.floor(plan.visitSeconds/60)+' 分・最晚 '+clock.format(plan.leaveBy)+' 離開',row);
                node('p','估計 '+clock.format(plan.arrival)+' 抵達・出發前請再核對',row,'node-note');
            }else node('p',option.reason,row,'node-note');
            action(row,'查看活動資訊',()=>{ctx.ui.activityId=option.event.id;encounters.sheet.close();draw();resultsHead.scrollIntoView({block:'start'});},'node-text');
        }
    }).catch(()=>{if(results.isConnected)node('p','地方來源暫時讀不到',results,'node-note');});
    const advanced=new Map();
    for(const [key,label,type,values] of [
        ['date','活動日期','date'],['time','活動時間','time'],
        ['category','活動分類',null,['市集','音樂節','展覽','文化活動','祭典','工作坊','校園活動','公益活動']],
        ['price','費用',null,['免費','付費']],['reservation','預約',null,['需要','不需要']],
        ['attendance','參與方式',null,['自由進出','完整參與']]
    ]){
        const control=type?field(panel.body,label,key,{type}):capsuleField(panel.body,label,[['','不限'],...values.map(value=>[value,value])]);
        advanced.set(key,control);
        control.addEventListener('input',event=>{filters[key]=event.target.value;draw();});
    }
    action(panel.body,'清除篩選',()=>{for(const key of Object.keys(filters))delete filters[key];draw();},'node-text');
    let detail=null;
    function openDetail(item){
        detail?.dialog.remove();
        detail=Sheet(parent,ctx,{key:'activity-'+item.id,title:item.title});
        detail.dialog.addEventListener('close',()=>{detail?.dialog.remove();detail=null;
            result.querySelector('[data-activity="'+CSS.escape(item.id)+'"] .place-card-more')?.focus({preventScroll:true});});
        detailBody(detail.body,item);
        bookmark(detail.head,item);detail.head.classList.remove('is-plain');
        detail.head.insertBefore(detail.head.lastElementChild,detail.head.children[1]);
        detail.open();
    }
    function bookmark(host,item){
        const chosen=ctx.data.activityFavorites.includes(item.id);
        const button=action(host,'',()=>ctx.undoable(data=>{
            data.activityFavorites=chosen?data.activityFavorites.filter(id=>id!==item.id):[...data.activityFavorites,item.id];
        },chosen?'已取消收藏活動':'已收藏活動'),'place-bookmark');
        button.innerHTML=glyph('bookmark',chosen);
        button.setAttribute('aria-pressed',String(chosen));
        button.setAttribute('aria-label',(chosen?'取消收藏 ':'收藏 ')+item.title);
        return button;
    }
    function detailBody(body,item){
        PlaceThumbnail(body,{src:activityArt(item),kind:'illustration'},{cls:'place-sheet-art'});
        if(item.category)node('p',item.category,body,'place-chip');
        const facts=node('dl',null,body,'place-detail-facts');
        const rows=[...activityFacts(item),
            {icon:'task',label:'預約',value:String(item.reservation??'').startsWith('https://')?'需預約（見活動網站）':item.reservation&&item.reservation!=='未知'?item.reservation:null,pending:'來源未提供'},
            {icon:'user',label:'參與方式',value:item.attendance&&item.attendance!=='未知'?item.attendance:null,pending:'來源未提供'}];
        // What the source gives gets a row each; everything it leaves out is named once, in one line.
        const missing=[];
        for(const fact of rows){
            if(!fact.value){if(!missing.includes(fact.label))missing.push(fact.label);continue;}
            const block=node('div',null,facts,'place-detail-fact');
            block.insertAdjacentHTML('afterbegin',icon(fact.icon));
            const text=node('div',null,block);node('dt',fact.label,text);node('dd',fact.value,text);
        }
        if(missing.length)node('p','來源未提供：'+missing.join('、'),body,'node-note activity-missing');
        const status=eventTime(item,Date.now()).state;
        node('p',statusText[status]??'需重新核對',body,'activity-status');
        if(item.admission)node('p','入場方式：'+({free:'免費入場',door:'現場購票',registration:'提前報名',reservation:'須預約',soldout:'額滿'})[item.admission],body,'node-note');
        const actions=node('section',null,body,'place-sheet-section');
        node('h4','安排這個活動',actions);
        if(!ctx.ui.demoWorkspace)loadPlaceData().then(catalog=>{
            if(!actions.isConnected)return;
            const mark=activityMark(item,catalog,ctx.data,Date.now());
            if(!mark)return;
            const collected=ctx.data.profile.activityMarks?.some(row=>row.id===mark.id);
            if(collected)node('p','活動紀念章已收錄',actions,'node-note');
            else action(actions,'收錄活動紀念章',()=>ctx.change(data=>{
                const verified=activityMark(item,catalog,data,Date.now());
                if(!verified)throw new Error('活動來源或定位證據已無法核對');
                const marks=data.profile.activityMarks??=[];
                if(!marks.some(row=>row.id===verified.id))marks.push(verified);
            },'已收錄活動紀念章'),'node-text lime');
        }).catch(()=>{});
        linkRow(actions,'規劃共遊','邀朋友一起排時間',()=>{ctx.ui.pageSheet=null;ctx.go('core-group');});
        const calendar=moreFields(actions,'加入本機行事曆');
        const {form,finish}=formFor(calendar,'確認活動時間',values=>{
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
        const source=node('section',null,body,'place-sheet-source');
        node('h4','資料來源',source);
        node('p',(feed.sources?.find(row=>row.sourceURL&&item.source?.startsWith?.(row.sourceURL))?.source??'文化部活動資料')+(item.checkedAt?'・資料更新 '+item.checkedAt.slice(0,10):''),source);
        node('p','圖片為 AI 插畫，非活動現場',source,'node-note');
        const url=node('a','查看官方資料 ↗',source,'node-text');url.href=item.originalSource??item.source??feed.sourceURL;url.target='_blank';url.rel='noopener noreferrer';
    }
    function draw(){
        reset.hidden=!ctx.ui.activityId;
        for(const [key,control] of advanced){control.value=filters[key]??'';control.sync?.();}
        const advancedCount=['date','time','reservation','attendance'].filter(key=>filters[key]).length+
            (filters.category&&!CATEGORY_PILLS.some(([,category])=>category===filters.category)?1:0)+(filters.price==='付費'?1:0);
        if(filterButton){filterButton.classList.toggle('is-active',advancedCount>0);
            filterButton.setAttribute('aria-label',advancedCount?'篩選活動（已套用 '+advancedCount+' 項）':'篩選活動');}
        pillHost.replaceChildren();
        const chosen=CATEGORY_PILLS.find(([,category,price])=>(filters.category||'')===category&&(filters.price||'')===price)?.[0]??'';
        pills(pillHost,'活動分類',CATEGORY_PILLS.map(([label])=>[label,label]),chosen,label=>{
            const [,category,price]=CATEGORY_PILLS.find(row=>row[0]===label);
            Object.assign(filters,{category,price});draw();
        });
        resultsHead.textContent=filters.category==='展覽'?'沿線展覽':'沿線活動';
        result.replaceChildren();
        const today=localDay();
        const nowTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(Date.now());
        const rows=filterActivities(normalizeActivities({...feed,items}),filters,today,nowTime).filter(item=>
            !['ended','cancelled','conflict'].includes(eventTime(item,Date.now()).state)).filter(item=>(!ctx.ui.activityId||item.id===ctx.ui.activityId)&&!advisoryFor(ctx.data.announcementDrafts,{id:item.id,kind:'activity',day:filters.date||today}).blocks);
        const priority=item=>availableOrder.includes(item.id)?availableOrder.indexOf(item.id):Infinity;
        rows.sort((a,b)=>priority(a)-priority(b));
        resultsHead.textContent+=rows.length?'・'+rows.length+' 筆':'';
        if(!rows.length){
            const empty=node('div',null,result,'place-empty');
            node('strong',feed.liveMissing?'活動資料暫時連不上':'目前沒有可列出的活動',empty);
            node('p',feed.liveMissing?'不代表沒有活動，請稍後再試':'資料過期、未核實或不符合篩選',empty);
            if(feed.liveMissing)action(empty,'重新讀取',()=>ctx.redraw(),'node-text');
        }else if(feed.liveMissing)node('p','桃園即時活動連不上，僅列先前核對過的活動',result,'node-note');
        for(const item of rows){
            const tile=node('article',null,result,'place-card activity-card');
            tile.dataset.activity=item.id;
            const open=()=>openDetail(item);
            PlaceThumbnail(tile,{src:activityArt(item),kind:'illustration'});
            const body=node('div',null,tile,'place-card-body');
            const head=node('div',null,body,'place-card-head');
            node('h3',item.title,head,'place-card-name');
            bookmark(head,item);
            if(item.category)node('p',item.category,body,'place-chip');
            const facts=node('ul',null,body,'place-facts');
            // The card shows what is known; what the source leaves out is listed in the detail, not repeated on every card.
            for(const fact of activityFacts(item).slice(0,3).filter(row=>row.confirmed))VerificationBadge(facts,fact);
            const more=action(body,'',open,'place-card-more');
            more.innerHTML='<span>查看詳情</span>'+glyph('chevron');
            more.setAttribute('aria-label','查看「'+item.title+'」詳情');
            tile.addEventListener('click',event=>{if(!event.target.closest('button,a'))open();});
        }
        const again=typeof ctx.ui.pageSheet==='string'&&ctx.ui.pageSheet.startsWith('activity-')&&ctx.ui.pageSheet!=='activity-filters'
            &&rows.find(item=>'activity-'+item.id===ctx.ui.pageSheet);
        if(again&&!detail)openDetail(again);
    }
    draw();
}
const draftTypes=['冷門景點','地方故事','商家公告','活動海報','營業資訊修正','主題探索路線','探索心得'];
export function draftSignals(copy){
    return [
        ['臨時公休',/臨時公休|暫停營業|店休/],['營業異動',/調整營業|營業時間變更/],
        ['活動取消',/取消/],['活動延期',/延期|改期/],['額滿',/額滿|已滿/],
        ['預約限制',/預約|限報名/],['分店差異',/分店|門市限定/]
    ].filter(([,pattern])=>pattern.test(copy)).map(([name])=>name);
}
export function announcementDrafts(parent,ctx){
    const {button:add}=pageTop(parent,ctx,'地方公告草稿',{action:{icon:'plus',label:'新增公告草稿',run:()=>{}}});
    node('p','草稿只存本機，請自行核對原文',parent,'page-lead');
    const sheet=Sheet(parent,ctx,{key:'announce-new',title:'新增公告草稿'});
    add.addEventListener('click',sheet.open);
    const {form,finish}=formFor(sheet.body,'儲存公告草稿',async values=>{
        const from=values.get('appliesFrom'),through=values.get('appliesThrough');
        if(from&&through&&through<from)throw new Error('適用迄日不可早於起日');
        const photo=await photoData(values.get('photo'));
        const target=values.get('target')||'';
        const [targetKind,targetId]=target.split(':');
        ctx.change(data=>{
            data.announcementDrafts.push({id:newId(),title:values.get('title').trim(),
                text:values.get('copy').trim(),source:values.get('source').trim(),confirmed:false,date:values.get('date'),
                appliesFrom:values.get('appliesFrom'),appliesThrough:values.get('appliesThrough'),targetId:targetId??'',targetKind:targetKind||'',
                place:values.get('place').trim(),type:values.get('type'),visibility:'private',review:'draft',photo:photo??''});
            ctx.ui.announcementText='';
        },'公告草稿已儲存');
        ctx.ui.pageSheet=null;sheet.dialog.close();
    });
    field(form,'公告名稱','title',{required:true});const copy=field(form,'公告原文','copy',{type:'textarea',required:true,max:3000,value:ctx.ui.announcementText??''});
    field(form,'草稿類型','type',{options:draftTypes.map(value=>[value,value]),value:'商家公告'});
    field(form,'來源發布日期','date',{type:'date',required:true,value:localDay()});
    const detail=moreFields(form,'地點、適用日期與來源');
    field(detail,'地點或分店名稱（保留原文）','place');
    const target=field(detail,'對應地點或活動','target',{options:[['','尚未核對']]});
    Promise.allSettled([loadPlaceData(),loadActivities()]).then(([places,events])=>{
        if(!target.isConnected)return;
        if(places.status==='fulfilled')for(const place of places.value.places)node('option',place.name,target).value='place:'+place.id;
        if(events.status==='fulfilled')for(const event of events.value.items)node('option',event.title,target).value='activity:'+event.id;
    });
    field(detail,'適用起日','appliesFrom',{type:'date'});
    field(detail,'適用迄日','appliesThrough',{type:'date'});
    field(detail,'來源網址（選填）','source',{type:'url'});
    const image=field(form,'公告照片（選填）','photo',{type:'file'});
    const feedback=node('p',null,form,'node-note');
    feedback.setAttribute('role','status');
    const ocr=action(form,'從公告照片擷取文字',async()=>{
        if(!image.files?.[0]){feedback.textContent='請先選公告照片';return;}
        ocr.disabled=true;
        try{
            const {readPicture}=await import('./ocr.js');
            const result=await readPicture(image.files[0],'text',message=>{feedback.textContent=message;});
            if(!result.text){feedback.textContent='沒讀到文字，請手動輸入';return;}
            copy.value=[copy.value,result.text].filter(Boolean).join('\n').slice(0,3000);
            feedback.textContent='已放入草稿，請核對日期、分店與異動';
        }catch(error){feedback.textContent=error.message;}
        finally{ocr.disabled=false;}
    },'node-text');
    const noticeKinds={'temporary-closure':'臨時公休','special-hours':'特殊營業時間','early-close':'提早打烊','sold-out':'售罄',
        'private-event':'包場','fully-booked':'額滿','reservation-required':'須預約','moved':'搬遷','permanently-closed':'歇業',
        'reopening':'重新開幕','cancelled':'取消','postponed':'延期','resumed':'恢復營業或照常舉行','none':'未找到臨時異動'};
    aiPanel(form,'AI 公告判讀',tools=>{
        const result=node('div',null,tools.parentElement,'node-ai-result');result.setAttribute('aria-live','polite');
        const read=action(tools,'AI 判讀公告',()=>runAi(read,feedback,async()=>{
            const file=image.files?.[0];
            if(!copy.value.trim()&&!file)throw new Error('請先貼上公告原文或選照片');
            const picture=file?await photoData(file):null;
            const published=form.elements.date.value||null;
            const answer=await aiRequest('/api/ai/notice',{text:copy.value.trim(),image:picture,published});
            if(!result.isConnected)return;
            result.replaceChildren();
            node('p','AI 判讀（草稿）：'+noticeKinds[answer.kind],result,'node-ai-heading');
            const dates=[answer.appliesFrom,answer.appliesThrough].filter(Boolean);
            node('p','適用日期：'+(dates.length?[...new Set(dates)].join(' ～ '):'公告未寫明'),result,'node-note');
            if(answer.branch)node('p','分店：'+answer.branch,result,'node-note');
            if(answer.hoursText)node('p','時間異動（原文）：'+answer.hoursText,result,'node-note');
            for(const quote of answer.quotes)node('blockquote',quote,result);
            node('p',{quoted:'依據：引文可在原文找到',unsupported:'AI 的依據找不到原文，請勿採用','image-only':'依據：只來自照片，請對照照片'}[answer.evidence]+
                '・查詢 '+new Date(answer.checkedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),result,'node-note');
            if(answer.kind==='none')node('p','公告沒寫到異動，不代表保證營業',result,'node-note');
            if(answer.evidence!=='unsupported'){
                if(answer.appliesFrom&&!form.elements.appliesFrom.value)form.elements.appliesFrom.value=answer.appliesFrom;
                if(answer.appliesThrough&&!form.elements.appliesThrough.value)form.elements.appliesThrough.value=answer.appliesThrough;
            }
            feedback.textContent='AI 判讀完成；儲存後須「確認已核對原文」才影響推薦';
        }));
    });
    node('p','僅存本機',form,'node-note');
    finish();
    if(!ctx.data.announcementDrafts.length){
        const empty=node('div',null,parent,'place-empty');
        node('strong','還沒有公告草稿',empty);
        action(empty,'新增公告草稿',sheet.open,'place-pill');
    }
    const list=node('div',null,parent,'notice-list');
    for(const item of ctx.data.announcementDrafts){
        const tile=node('article',null,list,'notice-card');
        const head=node('div',null,tile,'notice-head');
        node('strong',item.title,head);
        node('span',item.confirmed?'已核對':'未核對',head,'notice-state'+(item.confirmed?' is-done':''));
        node('p',[item.type,item.date,item.place].filter(Boolean).join('・')+'・僅本人可見',tile,'notice-meta');
        node('p',item.text,tile,'notice-text');
        const signals=draftSignals(item.text);
        if(signals.length)node('p','可能涉及：'+signals.join('、')+'・需逐項核對',tile,'node-note');
        if(item.appliesFrom||item.appliesThrough)node('p','適用期間：'+(item.appliesFrom||'起日未知')+' ～ '+(item.appliesThrough||'迄日未知'),tile,'node-note');
        if(item.appliesThrough&&item.appliesThrough<localDay())node('p','適用期間已過',tile,'node-note');
        if(item.place&&ctx.data.announcementDrafts.some(other=>other.id!==item.id&&other.place===item.place&&other.text!==item.text))
            node('p','同地點另有不同公告，請比對原文',tile,'node-note');
        if(item.photo){const photo=node('img',null,tile,'node-journal-photo');photo.src=item.photo;photo.alt='本機草稿附圖';}
        if(item.targetId){
            const advice=advisoryFor(ctx.data.announcementDrafts,{id:item.targetId,kind:item.targetKind,day:localDay()});
            node('p',advisoryCopy[advice.status],tile,'node-note');
        }
        const actions=node('div',null,tile,'notice-actions');
        if(!item.confirmed)action(actions,'確認已核對原文',()=>ctx.change(d=>{
            const draft=d.announcementDrafts.find(x=>x.id===item.id);
            draft.confirmed=true;
            draft.reviewedAt=new Date().toISOString();
        },'已記錄人工核對'),'notice-primary');
        if(item.source){const link=node('a','公告來源 ↗',actions,'notice-chip');link.href=item.source;link.target='_blank';link.rel='noopener noreferrer';}
        action(actions,'刪除',()=>ctx.remove(d=>{d.announcementDrafts=d.announcementDrafts.filter(x=>x.id!==item.id);},'草稿已刪除'),'notice-chip is-danger');
    }
}
