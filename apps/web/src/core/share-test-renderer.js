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
const FONT='"Noto Sans TC","PingFang TC","Round",system-ui,sans-serif';
const MONO='ui-monospace,"SFMono-Regular","Courier New",monospace';
const INK='#16151d', PAPER='#f2efe8';
const ACCENT={station:'#ff3b8d',stamp:'#ff3b8d',today:'#ff6a2b',month:'#3a4fd8',task:'#ff3b8d',map:'#3a4fd8',city:'#2f9e5b',journal:'#ff6a2b'};
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
async function loadImage(src){const image=new Image();image.src=src;await image.decode();return image;}
const tryImage=src=>src?loadImage(src).catch(()=>null):Promise.resolve(null);
function seeded(n){let seed=n;return ()=>(seed=(seed*16807)%2147483647)/2147483647;}
function cover(ctx,image,x,y,w,h){
    const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
    const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
}
function grain(ctx,w,h){
    const rand=seeded(11);
    for(let i=0;i<w*h/700;i++){
        ctx.fillStyle=rand()>.5?'rgba(40,30,20,.06)':'rgba(255,255,255,.18)';
        ctx.fillRect(rand()*w,rand()*h,1.8,1.8);
    }
}
// Paper torn along the top edge; the scene has no frame, it bleeds off both sides.
function tornRect(ctx,x,y,w,h,rand,depth){
    ctx.beginPath();ctx.moveTo(x,y+h);ctx.lineTo(x,y);
    for(let px=x;px<=x+w;px+=18)ctx.lineTo(px,y+(rand()-.5)*depth);
    ctx.lineTo(x+w,y+h);ctx.closePath();
}
// A loose hand-drawn underline, never perfectly straight.
function scribble(ctx,x,y,w,color,rand,size){
    ctx.save();ctx.strokeStyle=color;ctx.lineWidth=size;ctx.lineCap='round';ctx.lineJoin='round';
    for(let pass=0;pass<2;pass++){
        ctx.beginPath();ctx.moveTo(x,y+pass*size*1.4);
        for(let px=x;px<=x+w;px+=w/8)ctx.lineTo(px,y+pass*size*1.4+(rand()-.5)*size*1.6);
        ctx.stroke();
    }
    ctx.restore();
}
// Cut-out photo slapped on at an angle; it is allowed to run off the canvas edge.
function cutout(ctx,image,cx,cy,w,h,angle,{dim}={}){
    ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);
    ctx.shadowColor='rgba(20,15,10,.28)';ctx.shadowBlur=24;ctx.shadowOffsetY=10;
    ctx.fillStyle='#ffffff';ctx.fillRect(-w/2-10,-h/2-10,w+20,h+20);
    ctx.shadowColor='transparent';
    ctx.save();ctx.beginPath();ctx.rect(-w/2,-h/2,w,h);ctx.clip();
    if(dim)ctx.filter='grayscale(1)';
    if(image)cover(ctx,image,-w/2,-h/2,w,h);
    ctx.restore();ctx.restore();
}
// Memorial card drawn only from the user's own records; no sample numbers or placeholder copy.
// Composition breaks its own frame: giant type bleeds off the edge, the companion steps out of
// the scene in front of the type, cut-outs and the stamp hang over the canvas edges.
export async function renderTestShare(canvas,kind,themeLabel,desc,count,objects,privatePhoto,{stationId,day,role,frames=[],headline,lines=[]}={}) {
    const ctx=canvas.getContext('2d');
    const h=canvas.height, story=h>1080, k=story?1:0.62;
    const accent=ACCENT[kind]??'#ff3b8d';
    const rand=seeded(29);
    ctx.fillStyle=PAPER;ctx.fillRect(0,0,1080,h);
    const images=await Promise.all(frames.map(f=>f.photo&&privatePhoto?tryImage(privatePhoto):tryImage(f.scene?sceneDir+f.scene+'.png':null)));
    const photoMode=kind==='journal'&&privatePhoto;
    // 1. Scene: full width, torn top, bleeding past both sides.
    const sceneTop=story?760:440, sceneBottom=story?1600:930;
    ctx.save();tornRect(ctx,-20,sceneTop,1120,sceneBottom-sceneTop,rand,26*k+8);ctx.clip();
    ctx.fillStyle=accent;ctx.fillRect(0,sceneTop-30,1080,sceneBottom-sceneTop+30);
    if(images[0]){
        if(frames[0]?.dim)ctx.filter='grayscale(1)';
        cover(ctx,images[0],-20,sceneTop-20,1120,sceneBottom-sceneTop+20);ctx.filter='none';
    }
    ctx.restore();
    // 2. Extra records as cut-outs hanging off the right and left edges.
    if(story&&images[1])cutout(ctx,images[1],story?930:960,story?300:150,story?360:240,story?280:180,.09,{dim:frames[1]?.dim});
    if(story&&images[2])cutout(ctx,images[2],110,1450,story?320:220,story?250:170,-.08,{dim:frames[2]?.dim});
    // 3. Giant headline, bigger than the page, crossing into the scene.
    const word=headline||desc[0];
    let size=story?560:360;
    ctx.font='900 '+size+'px '+FONT;
    const squeeze=.86;
    const wordW=ctx.measureText(word).width*squeeze;
    const fit=Math.min(1,(1080*1.08)/wordW);
    size=Math.round(size*Math.max(fit,.55));
    ctx.save();ctx.font='900 '+size+'px '+FONT;
    ctx.fillStyle=accent;ctx.textBaseline='alphabetic';ctx.textAlign='left';
    ctx.translate(story?-28:-18,sceneTop+size*(story?.30:.30));ctx.scale(squeeze,1);
    ctx.fillText(word,0,0);
    ctx.restore();
    // 4. Companion steps out of the scene, in front of the type, off the right edge.
    if(!photoMode){
        const buddy=await tryImage('assets/characters/'+(role||'green_explorer')+'/happy.png');
        // Only the head and shoulder cross the type, so the word stays readable.
        const b=story?520:330;
        if(buddy)ctx.drawImage(buddy,1080-b*0.66,sceneTop-b*0.34,b,b);
    }
    // 5. Stamp slapped over the torn edge, half outside the page.
    const frame0=frames[0];
    if(frame0?.stamp){
        const art=frame0.got&&stampArt[frame0.stamp]?await tryImage('assets/'+stampArt[frame0.stamp]+'.png'):null;
        const sw=story?330:220, sh=sw*.66;
        ctx.save();ctx.translate(story?150:96,sceneBottom-(story?130:80));ctx.rotate(-.18);
        ctx.shadowColor='rgba(20,15,10,.3)';ctx.shadowBlur=20;ctx.shadowOffsetY=8;
        ctx.fillStyle='#fff';ctx.fillRect(-sw/2-12,-sh/2-12,sw+24,sh+24);ctx.shadowColor='transparent';
        if(art)ctx.drawImage(art,-sw/2,-sh/2,sw,sh);
        else{ctx.fillStyle=INK;ctx.font='900 '+Math.round(sw*.17)+'px '+FONT;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('待打卡',0,0);}
        ctx.restore();
    }
    // 6. Small editorial labels at the corners.
    ctx.fillStyle=INK;ctx.textBaseline='alphabetic';
    ctx.font='800 '+(story?30:22)+'px '+FONT;ctx.textAlign='left';
    ctx.fillText('NODE 節點',64,story?110:70);
    ctx.font='700 '+(story?26:20)+'px '+MONO;ctx.textAlign='right';
    ctx.fillText(themeLabel,1016,story?110:70);
    ctx.fillRect(64,story?134:88,952,3);
    // Subtitle with a hand-drawn underline.
    ctx.textAlign='left';ctx.font='900 '+(story?64:42)+'px '+FONT;
    const [sub]=fitShareTitle(desc[1]??'',v=>ctx.measureText(v).width,story?620:600,1);
    const subY=story?250:150;
    ctx.fillText(sub,64,subY);
    scribble(ctx,60,subY+(story?22:14),Math.min(ctx.measureText(sub).width+10,story?640:620),accent,rand,story?7:5);
    if(desc[0]&&desc[0]!==word){ctx.font='700 '+(story?34:24)+'px '+FONT;ctx.fillText(desc[0],64,subY+(story?84:54));}
    // 7. Typewriter record lines below the scene, spread edge to edge.
    ctx.font='700 '+(story?28:20)+'px '+MONO;
    const rows=(lines.length?lines:[['—','還沒有可分享的紀錄','']]).slice(0,story?4:2);
    let ly=sceneBottom+(story?70:48);
    for(const row of rows){
        const cells=row.filter(Boolean);
        const widths=cells.map(c=>ctx.measureText(c).width);
        const gap=cells.length>1?(952-widths.reduce((a,b)=>a+b,0))/(cells.length-1):0;
        let x=64;
        cells.forEach((c,i)=>{ctx.textAlign='left';ctx.fillText(c,x,ly);x+=widths[i]+gap;});
        ly+=story?44:30;
    }
    ctx.textAlign='right';ctx.font='700 '+(story?24:18)+'px '+MONO;
    ctx.fillText((day??'').replaceAll('-','.')+' · 個人探索紀錄',1016,h-(story?44:26));
    grain(ctx,1080,h);
}
