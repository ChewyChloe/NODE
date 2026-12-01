import {stations} from '../local/domain.js';

// Legacy output for export tests. Formal compositions are awaiting approved assets.
export async function renderTestShare(canvas,kind,themeLabel,desc,count,objects,privatePhoto) {
    const ctx=canvas.getContext('2d');
    const h=canvas.height, story=h>1080;
    const navy='#171935';
    const palette = {station:['#e0d4ff','#c8f773'],stamp:['#ffcde5','#ff8dc7'],
        today:['#ffe9b9','#ffad82'],month:['#e2ecb9','#9be26e'],task:['#fde0ef','#ffe551'],
        map:['#d9e4ff','#8ec4ff'],city:['#dcf5ab','#377af7'],journal:['#ffcfeb','#ffd94a']};
    const [paper,figure] = palette[kind];
    ctx.fillStyle=paper;ctx.fillRect(0,0,1080,h);
    ctx.fillStyle=navy;ctx.textAlign='left';ctx.font='bold 38px system-ui';ctx.fillText('節點・匯出測試',140,170);
    ctx.font='bold 34px system-ui';ctx.fillText(themeLabel,140,265);
    ctx.font='900 79px system-ui';ctx.fillText(desc[0],140,383,790);
    ctx.font='bold 42px system-ui';ctx.fillText(desc[1],140,464,790);
    const y=story?1140:655;
    if(kind==='journal'&&privatePhoto){
        const photo=new Image();photo.src=privatePhoto;await photo.decode();
        const scale=Math.min(760/photo.naturalWidth,(story?820:365)/photo.naturalHeight);
        const width=photo.naturalWidth*scale,height=photo.naturalHeight*scale;
        ctx.drawImage(photo,(1080-width)/2,story?630:520,width,height);
    } else if(kind==='city'){
        const unlocked=objects.filter(o=>o.unlocked);
        ctx.fillStyle=figure;ctx.beginPath();ctx.ellipse(540,y+70,340,73,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=navy;ctx.font='bold 38px system-ui';ctx.textAlign='center';ctx.fillText(unlocked.length?unlocked[0].title:'還沒有解鎖物件',540,y+200);ctx.textAlign='left';
    } else if(kind==='map') {
        const xs=[240,540,840], ys=[y+38,y+12,y-42];
        ctx.strokeStyle='#767dd4';ctx.lineWidth=18;ctx.lineCap='round';
        ctx.beginPath();xs.forEach((x,i)=>i===0?ctx.moveTo(x,ys[i]):ctx.lineTo(x,ys[i]));ctx.stroke();
        for(const [i,station] of [...stations].reverse().entries()){
            ctx.fillStyle=count.has(station.id)?'#f957aa':'#fff9f3';
            ctx.beginPath();ctx.arc(xs[i],ys[i],33,0,Math.PI*2);ctx.fill();ctx.stroke();
            ctx.fillStyle=navy;ctx.font='bold 36px system-ui';ctx.textAlign='center';ctx.fillText(station.name,xs[i],ys[i]+102);
        }
        ctx.textAlign='left';
    }
    ctx.fillStyle=navy;ctx.font='bold 31px system-ui';ctx.fillText('待正式視覺核准',140,h-134);
}
