import {node,field,action,formFor,photoData,moreFields,sheetHandle} from '../local/ui.js';
import {linkRow} from './place-ui.js';
import {localDay,newId} from '../local/domain.js';
import {REPORT_TYPE,advisoryCopy,advisoryFor} from './place-intelligence.js';
import {aiPanel,aiRequest,runAi} from './ai.js';

const STATUS={place:[['臨時公休','公休'],['額滿','額滿或只收預約']],activity:[['取消','取消'],['延期','延期'],['額滿','額滿']]};
const noticeKinds={'temporary-closure':'臨時公休','special-hours':'特殊營業時間','early-close':'提早打烊','sold-out':'售罄',
    'private-event':'包場','fully-booked':'額滿','reservation-required':'須預約','moved':'搬遷','permanently-closed':'歇業',
    'reopening':'重新開幕','cancelled':'取消','postponed':'延期','resumed':'恢復營業或照常舉行','none':'未找到臨時異動'};

/** What a report is saved as. Kept apart from the form so the rule can be tested. */
export function reportRecord({id,target,status,from,through,text='',source='',photo='',today}){
    if(!STATUS[target.kind]?.some(([value])=>value===status))throw new Error('請選擇狀況');
    if(!from||!through)throw new Error('請選擇日期');
    if(through<from)throw new Error('結束日期不能早於開始日期');
    if(through<today)throw new Error('這段日期已經過了');
    return {id,title:(target.name+'・'+status).slice(0,200),text:(status+'\n'+text.trim()).trim(),source:source.trim(),confirmed:true,
        reviewedAt:new Date().toISOString(),date:today,appliesFrom:from,appliesThrough:through,targetId:target.id,targetKind:target.kind,
        place:target.name.slice(0,200),type:REPORT_TYPE,visibility:'private',review:'draft',photo};
}

/** 回報公休, inside the sheet of the place or activity it is about. */
export function noticeReport(body,ctx,target){
    if(ctx.ui.demoWorkspace)return;
    const word=target.kind==='activity'?'回報取消或延期':'回報公休';
    const host=node('section',null,body,'place-sheet-section notice-report');
    noticeList(host,ctx,ctx.data.announcementDrafts.filter(row=>row.targetId===target.id&&(row.targetKind||'place')===target.kind));
    const dialog=node('dialog',null,host,'corridor-sheet place-sheet');
    sheetHandle(dialog);
    const head=node('div',null,dialog,'corridor-sheet-head place-sheet-head is-plain');
    const title=node('h3',word,head);title.id='notice-report-title';dialog.setAttribute('aria-labelledby',title.id);
    action(head,'關閉',()=>dialog.close(),'node-text');
    // A tap must not reach the place sheet this one sits in; a tap above the sheet closes only this one.
    dialog.addEventListener('click',event=>{
        event.stopPropagation();
        if(event.target===dialog&&event.clientY<dialog.getBoundingClientRect().top)dialog.close();
    });
    const inner=node('div',null,dialog,'place-sheet-body');
    node('strong',target.name,inner,'notice-report-name');
    linkRow(host,word,target.kind==='activity'?'回報後不再列出，可在「我的 › 資料」刪除':'回報的日子不會推薦這裡',()=>{dialog.showModal();dialog.scrollTop=0;});

    const {form,finish}=formFor(inner,'儲存回報',async values=>{
        const photo=await photoData(values.get('photo'));
        const row=reportRecord({id:newId(),target,status:values.get('status'),from:values.get('appliesFrom'),through:values.get('appliesThrough'),
            text:values.get('copy')??'',source:values.get('source')??'',photo:photo??'',today:localDay()});
        await ctx.change(data=>{data.announcementDrafts.push(row);},target.kind==='activity'?'已回報，不再列出這個活動':'已回報，這幾天不會推薦');
    });
    field(form,'狀況','status',{options:STATUS[target.kind],value:STATUS[target.kind][0][0]});
    field(form,'從哪天','appliesFrom',{type:'date',required:true,value:localDay()});
    field(form,'到哪天','appliesThrough',{type:'date',required:true,value:localDay()});
    const more=moreFields(form,'附上公告');
    const image=field(more,'公告照片','photo',{type:'file'});
    const copy=field(more,'公告文字','copy',{type:'textarea',max:2900});
    field(more,'公告網址','source',{type:'url'});
    const feedback=node('p',null,more,'node-note');feedback.setAttribute('role','status');
    const ocr=action(more,'讀出照片裡的文字',async()=>{
        if(!image.files?.[0]){feedback.textContent='請先選公告照片';return;}
        ocr.disabled=true;
        try{
            const {readPicture}=await import('./ocr.js');
            const result=await readPicture(image.files[0],'text',message=>{feedback.textContent=message;});
            if(!result.text){feedback.textContent='沒讀到文字，請手動輸入';return;}
            copy.value=[copy.value,result.text].filter(Boolean).join('\n').slice(0,2900);
            feedback.textContent='已放進公告文字，請核對日期與分店';
        }catch(error){feedback.textContent=error.message;}
        finally{ocr.disabled=false;}
    },'node-text');
    aiPanel(more,'AI 公告判讀',tools=>{
        const result=node('div',null,tools.parentElement,'node-ai-result');result.setAttribute('aria-live','polite');
        const read=action(tools,'AI 判讀公告',()=>runAi(read,feedback,async()=>{
            const file=image.files?.[0];
            if(!copy.value.trim()&&!file)throw new Error('請先貼上公告文字或選照片');
            const picture=file?await photoData(file):null;
            const answer=await aiRequest('/api/ai/notice',{text:copy.value.trim(),image:picture,published:localDay()});
            if(!result.isConnected)return;
            result.replaceChildren();
            node('p','AI 判讀：'+noticeKinds[answer.kind],result,'node-ai-heading');
            const dates=[answer.appliesFrom,answer.appliesThrough].filter(Boolean);
            node('p','適用日期：'+(dates.length?[...new Set(dates)].join(' ～ '):'公告未寫明'),result,'node-note');
            if(answer.branch)node('p','分店：'+answer.branch,result,'node-note');
            if(answer.hoursText)node('p','時間異動（原文）：'+answer.hoursText,result,'node-note');
            for(const quote of answer.quotes)node('blockquote',quote,result);
            node('p',{quoted:'依據：引文可在原文找到',unsupported:'AI 的依據找不到原文，請勿採用','image-only':'依據：只來自照片，請對照照片'}[answer.evidence]+
                '・查詢 '+new Date(answer.checkedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'}),result,'node-note');
            // The dates are a suggestion in the form; nothing is saved until the person presses 儲存回報.
            if(answer.evidence!=='unsupported'&&dates.length){
                form.elements.appliesFrom.value=dates[0];
                form.elements.appliesThrough.value=dates.at(-1);
            }
            feedback.textContent=answer.evidence==='unsupported'||!dates.length?'AI 判讀完成，日期請自己填':'已填入日期，請對照公告再儲存';
        }));
    });
    node('p','只存在這台裝置，別人看不到',form,'node-note');
    finish();
}

/** Saved notices, including ones written before 回報公休 existed. */
export function noticeList(parent,ctx,rows){
    if(!rows.length)return;
    const list=node('div',null,parent,'notice-list'),today=localDay();
    for(const item of rows){
        const report=item.type===REPORT_TYPE;
        const tile=node('article',null,list,'notice-card');
        const head=node('div',null,tile,'notice-head');
        node('strong',item.title,head);
        const over=item.appliesThrough&&item.appliesThrough<today;
        const state=over?'已過期':report?'已回報':item.confirmed?'已核對':'未核對';
        node('span',state,head,'notice-state'+(item.confirmed&&!over?' is-done':''));
        node('p',item.appliesFrom||item.appliesThrough?[...new Set([item.appliesFrom||'起日未知',item.appliesThrough||'迄日未知'])].join(' ～ '):'沒有填適用日期',tile,'notice-meta');
        const text=report?item.text.split('\n').slice(1).join('\n'):item.text;
        if(text)node('p',text,tile,'notice-text');
        if(item.photo){const photo=node('img',null,tile,'node-journal-photo');photo.src=item.photo;photo.alt='公告照片';}
        if(!over&&!report&&item.targetId){
            const advice=advisoryFor([item],{id:item.targetId,kind:item.targetKind||'place',day:today});
            if(advice.blocks)node('p',advisoryCopy[advice.status],tile,'node-note');
            else if(item.confirmed&&!item.source)node('p','沒有公告網址，不影響推薦',tile,'node-note');
        }
        const actions=node('div',null,tile,'notice-actions');
        if(!item.confirmed)action(actions,'確認已核對原文',()=>ctx.change(d=>{
            const draft=d.announcementDrafts.find(x=>x.id===item.id);
            draft.confirmed=true;draft.reviewedAt=new Date().toISOString();
        },'已記錄人工核對'),'notice-primary');
        if(item.source){const link=node('a','公告來源 ↗',actions,'notice-chip');link.href=item.source;link.target='_blank';link.rel='noopener noreferrer';}
        action(actions,'刪除',()=>ctx.remove(d=>{d.announcementDrafts=d.announcementDrafts.filter(x=>x.id!==item.id);},'已刪除'),'notice-chip is-danger');
    }
}
