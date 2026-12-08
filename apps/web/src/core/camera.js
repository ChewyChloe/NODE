import {node,action,field,formFor,photoData} from '../local/ui.js';
import {localDay,newId,stations,places} from '../local/domain.js';
import {range} from './lens.js';

function encode(image,width,height,zoom,turns) {
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,640/Math.max(width,height));
    canvas.width=Math.max(1,Math.round((turns%2?height:width)*scale));
    canvas.height=Math.max(1,Math.round((turns%2?width:height)*scale));
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(turns*Math.PI/2);
    ctx.drawImage(image,(width-width/zoom)/2,(height-height/zoom)/2,width/zoom,height/zoom,
        -width*scale/2,-height*scale/2,width*scale,height*scale);
    return canvas.toDataURL('image/jpeg',.8);
}
export function camera(parent,ctx){
    const holder=node('div',null,parent,'core-camera-frame');
    const video=node('video',null,holder);video.autoplay=true;video.muted=true;video.playsInline=true;video.hidden=true;
    const photo=node('img',null,holder);photo.alt='編輯後的照片';photo.hidden=true;
    const status=node('p','選擇照片，或在支援相機的裝置上拍一張。',parent,'node-note');status.setAttribute('role','status');
    const row=node('div',null,parent,'core-segments');
    let stream,image,metadata,zoom=1,turns=0,request=0;
    function stop(){request++;stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;video.hidden=true;}
    const leave=()=>{if(location.hash!=='#core-camera'){stop();window.removeEventListener('hashchange',leave);}};
    window.addEventListener('hashchange',leave);
    const observer=new MutationObserver(()=>{if(!holder.isConnected){stop();window.removeEventListener('hashchange',leave);observer.disconnect();}});
    observer.observe(parent.parentElement,{childList:true,subtree:true});
    function refresh(){
        if(!image)return;
        photo.src=encode(image,image.naturalWidth,image.naturalHeight,zoom,turns);
        photo.hidden=false;
    }
    async function load(data,source,token){
        const next=new Image();next.src=data;await next.decode();
        if(token!==request||!holder.isConnected)return;
        image=next;turns=0;zoom=1;slider.value=100;slider.dispatchEvent(new Event('input'));
        metadata={photoSource:source,photoTime:new Date().toISOString()};
        status.textContent='可裁切或旋轉，再存入日誌。';
    }
    if(window.nodeNative?.photo){
        for(const [label,source] of [['開啟相機','camera'],['從相簿選擇','upload']]){
            action(row,label,async()=>{
                stop();const token=request;
                try{
                    const data=await window.nodeNative.photo(source);
                    if(data)await load(data,source,token);
                }catch{if(token===request)status.textContent='未取得照片，可重試或改用上傳。';}
            });
        }
    }else{
    action(row,'開啟相機',async()=>{
        stop();const token=request;
        if(!navigator.mediaDevices?.getUserMedia){status.textContent='這個網址或裝置無法使用相機，請上傳照片。';return;}
        try {
            const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
            if(token!==request||!holder.isConnected){next.getTracks().forEach(track=>track.stop());return;}
            stream=next;video.srcObject=stream;video.hidden=false;status.textContent='相機已開啟。';
        } catch(error){if(token===request)status.textContent=error.name==='NotAllowedError'?'相機權限未開啟，可改用上傳。':'無法開啟相機，可改用上傳。';}
    });
    action(row,'拍照',async()=>{
        if(!video.videoWidth||!stream){status.textContent='請先開啟相機並等待畫面。';return;}
        const data=encode(video,video.videoWidth,video.videoHeight,1,0);
        stop();try{await load(data,'camera',request);}catch{status.textContent='無法讀取相機照片。';}
    });
    action(row,'關閉相機',stop,'node-text');
    }
    const upload=field(parent,'上傳照片','image',{type:'file'});
    upload.addEventListener('change',async()=>{
        stop();const token=request;
        try{const data=await photoData(upload.files[0]);if(data)await load(data,'upload',token);}
        catch(error){if(token===request)status.textContent=error.message;}
    });
    action(parent,'帶入文字與行程核對',()=>{
        if(!image){status.textContent='先拍攝或上傳圖片，再開始核對。';return;}
        ctx.ui.calendarImport={rows:[],warnings:[],image:photo.src,imageText:''};
        stop();ctx.go('local-calendar-import');
    },'node-text');
    const slider=range(parent,'置中裁切',100,{min:100,max:300},n=>n+'%',value=>{zoom=value/100;refresh();});
    action(parent,'旋轉 90 度',()=>{
        if(!image){status.textContent='先拍攝或上傳照片，才能旋轉。';return;}
        turns=(turns+1)%4;refresh();status.textContent='已旋轉 '+turns*90+' 度。';
    },'node-text');
    action(parent,'移除照片',()=>{stop();image=null;metadata=null;photo.removeAttribute('src');photo.hidden=true;upload.value='';status.textContent='已移除尚未儲存的照片。';},'node-text');
    const {form,finish}=formFor(parent,'存入照片日誌',async values=>{
        if(!image)throw new Error('請先拍照或上傳照片');
        const station=values.get('station'),place=values.get('place');
        if(place&&!places.some(p=>p.id===place&&p.station===station))throw new Error('景點與站點不一致');
        if(await ctx.change(d=>d.entries.push({id:newId(),date:localDay(),station,place,type:places.find(p=>p.id===place)?.type??'車站',
            text:values.get('text').trim(),photo:photo.src,...metadata}),'照片已存入本機日誌')){
            ctx.ui.journalFilter={};stop();ctx.go('local-journal');
        }
    });
    field(form,'關聯站點','station',{options:stations.map(s=>[s.id,s.name]),value:'yingge'});
    field(form,'關聯景點','place',{options:[['','無'],...places.map(p=>[p.id,p.name])]});
    field(form,'照片日誌','text',{type:'textarea',max:3000});
    finish();
}
