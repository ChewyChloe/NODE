import {stations} from '../local/domain.js';

const graphemes=new Intl.Segmenter('zh-TW',{granularity:'grapheme'});
export function fitShareTitle(title,measure,width,limit=2){
    const lines=[''];
    for(const {segment} of graphemes.segment(title)){
        const index=lines.length-1;
        if(measure(lines[index]+segment)<=width)lines[index]+=segment;
        else if(lines.length<limit)lines.push(segment);
        else{
            const last=[...graphemes.segment(lines[index])].map(row=>row.segment);
            while(last.length&&measure(last.join('')+'…')>width)last.pop();
            lines[index]=last.join('')+'…';
            break;
        }
    }
    return lines;
}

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
    ctx.font='800 72px system-ui';
    const title=fitShareTitle(desc[0],value=>ctx.measureText(value).width,790);
    title.forEach((line,index)=>ctx.fillText(line,140,370+index*84));
    ctx.font='bold 42px system-ui';
    const [subtitle]=fitShareTitle(desc[1],value=>ctx.measureText(value).width,790,1);
    ctx.fillText(subtitle,140,title.length===2?515:464);
    const y=story?1140:655;
    if(kind==='journal'&&privatePhoto){
        const photo=new Image();photo.src=privatePhoto;await photo.decode();
        const photoTop=story?630:title.length===2?550:520;
        const scale=Math.min(760/photo.naturalWidth,(story?820:920-photoTop)/photo.naturalHeight);
        const width=photo.naturalWidth*scale,height=photo.naturalHeight*scale;
        ctx.drawImage(photo,(1080-width)/2,photoTop,width,height);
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
