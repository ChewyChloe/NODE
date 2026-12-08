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

const stampArt={yingge:'stamp-0',zhongli:'stamp-1',taipei:'stamp-2'};
const sceneDir='assets/scenes/assets/';
const FONT='"Round","Noto Sans TC",system-ui,sans-serif';
const INK='#22202e', MUTED='#8a8273', PAPER='#f6f1e7';
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
async function loadImage(src){const image=new Image();image.src=src;await image.decode();return image;}
const tryImage=src=>src?loadImage(src).catch(()=>null):Promise.resolve(null);
function cover(ctx,image,x,y,w,h){
    const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
    const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
}
// Fine paper grain from a fixed seed, so the same records always export the same image.
function grain(ctx,w,h){
    let seed=7;const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
    for(let i=0;i<w*h/900;i++){
        ctx.fillStyle=rand()>.5?'rgba(120,100,70,.05)':'rgba(255,255,255,.35)';
        ctx.fillRect(rand()*w,rand()*h,1.6,1.6);
    }
}
function spaced(ctx,text,x,y,spacing,align='left'){
    const chars=[...text];
    const width=chars.reduce((sum,c)=>sum+ctx.measureText(c).width,0)+spacing*(chars.length-1);
    let cx=align==='center'?x-width/2:x;
    ctx.textAlign='left';
    for(const c of chars){ctx.fillText(c,cx,y);cx+=ctx.measureText(c).width+spacing;}
}
// Polaroid: white card, square photo, caption strip with place and date.
function polaroid(ctx,{image,caption,note,dim},cx,cy,w,angle){
    const pad=w*0.045, photo=w-pad*2, h=photo+pad+w*0.2;
    ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);
    ctx.shadowColor='rgba(60,45,20,.22)';ctx.shadowBlur=w*0.06;ctx.shadowOffsetY=w*0.025;
    ctx.fillStyle='#fffdf8';ctx.fillRect(-w/2,-h/2,w,h);
    ctx.shadowColor='transparent';
    const px=-w/2+pad, py=-h/2+pad;
    ctx.fillStyle='#e9e3d6';ctx.fillRect(px,py,photo,photo);
    if(image){
        ctx.save();ctx.beginPath();ctx.rect(px,py,photo,photo);ctx.clip();
        if(dim)ctx.filter='grayscale(1) opacity(.55)';
        cover(ctx,image,px,py,photo,photo);
        ctx.filter='none';
        ctx.fillStyle='rgba(255,226,180,.10)';ctx.fillRect(px,py,photo,photo);
        ctx.restore();
    }
    const strip=py+photo, stripH=h/2-strip;
    ctx.fillStyle=INK;ctx.textBaseline='middle';
    const big=Math.round(w*0.06);
    ctx.font='800 '+big+'px '+FONT;
    const [line]=fitShareTitle(caption??'',v=>ctx.measureText(v).width,photo*(note?0.62:1),1);
    ctx.textAlign='left';ctx.fillText(line,px,strip+stripH/2);
    if(note){
        ctx.fillStyle=MUTED;ctx.font='700 '+Math.round(w*0.042)+'px '+FONT;
        ctx.textAlign='right';ctx.fillText(note,px+photo,strip+stripH/2);
    }
    ctx.restore();
    return {w,h};
}
// Memorial card drawn only from the user's own records; no sample numbers or placeholder copy.
// Retro-style recap: warm paper, generous space, tilted Polaroids of real visits.
export async function renderTestShare(canvas,kind,themeLabel,desc,count,objects,privatePhoto,{stationId,day,role,frames=[]}={}) {
    const ctx=canvas.getContext('2d');
    const h=canvas.height, story=h>1080;
    try{await document.fonts?.load('800 40px "Round"');}catch{}
    ctx.fillStyle=PAPER;ctx.fillRect(0,0,1080,h);
    grain(ctx,1080,h);
    const left=96;
    ctx.textBaseline='alphabetic';
    ctx.fillStyle=MUTED;ctx.font='800 '+(story?28:24)+'px '+FONT;
    spaced(ctx,'NODE 節點・'+themeLabel,left,story?170:120,story?5:4);
    ctx.fillStyle=INK;
    const titleSize=story?108:78;
    ctx.font='900 '+titleSize+'px '+FONT;
    const showBuddy=!(kind==='journal'&&privatePhoto);
    const title=fitShareTitle(desc[0],v=>ctx.measureText(v).width,showBuddy?(story?640:700):888);
    let y=(story?300:212);
    title.forEach(line=>{ctx.textAlign='left';ctx.fillText(line,left,y);y+=titleSize*1.1;});
    ctx.fillStyle='#5f594d';ctx.font='700 '+(story?40:32)+'px '+FONT;
    ctx.fillText(desc[1],left,y+(story?0:-8));
    // Collage area.
    const top=y+(story?60:30), bottom=h-(story?200:110);
    const images=await Promise.all(frames.map(f=>f.photo&&privatePhoto?tryImage(privatePhoto):tryImage(f.scene?sceneDir+f.scene+'.png':null)));
    const items=frames.map((f,i)=>({...f,image:images[i]}));
    const midY=(top+bottom)/2, area=bottom-top;
    const n=items.length;
    // Later Polaroids sit lower and are painted first, so every caption strip stays visible.
    const layouts=story?{
        1:[[540,midY,760,-.03]],
        2:[[420,top+area*.31,580,-.06],[660,top+area*.70,580,.05]],
        3:[[330,top+area*.22,480,-.07],[740,top+area*.48,480,.05],[390,top+area*.76,480,-.03]]
    }:{
        1:[[540,midY,460,-.03]],
        2:[[300,midY,400,-.06],[780,midY+16,400,.05]],
        3:[[215,midY,300,-.06],[540,midY-14,300,.04],[865,midY+8,300,-.05]]
    };
    let last=null;
    for(const [i,item] of [...items.entries()].reverse()){
        const [cx,cy,w,angle]=layouts[Math.min(n,3)][i];
        last={cx,cy,...polaroid(ctx,item,cx,cy,w,angle),angle};
        if(item.stamp){
            const art=item.got&&stampArt[item.stamp]?await tryImage('assets/'+stampArt[item.stamp]+'.png'):null;
            const sw=w*0.34, sh=sw*0.66, sx=cx+w*0.36, sy=cy-last.h*0.42;
            ctx.save();ctx.translate(sx,sy);ctx.rotate(.14);
            ctx.shadowColor='rgba(60,45,20,.2)';ctx.shadowBlur=18;ctx.shadowOffsetY=6;
            ctx.fillStyle='#ffffff';roundRect(ctx,-sw/2-12,-sh/2-12,sw+24,sh+24,18);ctx.fill();
            ctx.shadowColor='transparent';
            if(art)ctx.drawImage(art,-sw/2,-sh/2,sw,sh);
            else{
                ctx.setLineDash([12,10]);ctx.strokeStyle=MUTED;ctx.lineWidth=4;roundRect(ctx,-sw/2,-sh/2,sw,sh,12);ctx.stroke();ctx.setLineDash([]);
                ctx.fillStyle=MUTED;ctx.font='800 '+Math.round(sw*0.16)+'px '+FONT;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('待打卡',0,0);
            }
            ctx.restore();
        }
    }
    // Companion stands beside the title, clear of every caption.
    if(showBuddy){
        const buddy=await tryImage('assets/characters/'+(role||'green_explorer')+'/happy.png');
        const size=story?250:170;
        if(buddy)ctx.drawImage(buddy,1080-(story?80:70)-size,story?170:60,size,size);
    }
    ctx.textBaseline='alphabetic';
    ctx.fillStyle=MUTED;ctx.font='800 '+(story?28:22)+'px '+FONT;
    spaced(ctx,(day??'').replaceAll('-','.'),540,h-(story?110:56),story?6:4,'center');
}
