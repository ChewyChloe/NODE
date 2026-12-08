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
const stationScene={yingge:'culture/pottery_workshop_v1',taipei:'railway/urban_rail_v2',zhongli:'railway/station_exterior_v2'};
const kindScene={today:'railway/train_window_v1',month:'nature/urban_park_v2',task:'culture/historic_street_v1',
    map:'railway/urban_rail_v2',city:'nature/urban_park_v2',journal:'nature/riverside_v1'};
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
async function loadImage(src){const image=new Image();image.src=src;await image.decode();return image;}
const tryImage=src=>loadImage(src).catch(()=>null);
function cover(ctx,image,x,y,w,h){
    const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
    const iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
}
// Memorial card drawn only from the user's own records; no sample numbers or placeholder copy.
// Layout follows mockup 4-8: sky background, large title, one big scene and the travel companion.
export async function renderTestShare(canvas,kind,themeLabel,desc,count,objects,privatePhoto,{stationId,day,role}={}) {
    const ctx=canvas.getContext('2d');
    const h=canvas.height, story=h>1080;
    const navy='#171935';
    const accent={station:'#c8f773',stamp:'#ff9fcf',today:'#ffd27a',month:'#c8f773',task:'#ffe551',map:'#a9cbff',city:'#c8f773',journal:'#ffd94a'}[kind]??'#c8f773';
    const sky=ctx.createLinearGradient(0,0,0,h);
    sky.addColorStop(0,'#a9dcff');sky.addColorStop(.6,'#e4f4ff');sky.addColorStop(1,'#f4fbe6');
    ctx.fillStyle=sky;ctx.fillRect(0,0,1080,h);
    const left=90;
    ctx.fillStyle=navy;ctx.textAlign='left';ctx.textBaseline='alphabetic';
    ctx.font='900 38px system-ui';ctx.fillText('節點 NODE',left,story?140:110);
    ctx.font='bold 30px system-ui';
    const pillW=ctx.measureText(themeLabel).width+52, pillY=story?176:140;
    ctx.fillStyle=accent;roundRect(ctx,left,pillY,pillW,60,30);ctx.fill();
    ctx.fillStyle=navy;ctx.fillText(themeLabel,left+26,pillY+41);
    const titleSize=story?112:84;
    ctx.font='900 '+titleSize+'px system-ui';
    const title=fitShareTitle(desc[0],value=>ctx.measureText(value).width,900);
    let y=pillY+60+(story?140:100);
    title.forEach(line=>{ctx.fillText(line,left,y);y+=titleSize*1.12;});
    ctx.font='bold '+(story?46:38)+'px system-ui';
    const [subtitle]=fitShareTitle(desc[1],value=>ctx.measureText(value).width,900,1);
    ctx.fillText(subtitle,left,y+(story?4:0));
    // Scene frame.
    const top=y+(story?70:46), bottom=h-(story?190:130);
    const frameX=60,frameW=960,frameH=bottom-top,radius=story?64:48;
    const photo=kind==='journal'&&privatePhoto?await tryImage(privatePhoto):null;
    const sceneId=(kind==='station'||kind==='stamp')?stationScene[stationId]:kindScene[kind];
    const scene=photo??(sceneId?await tryImage(sceneDir+sceneId+'.png'):null);
    ctx.save();roundRect(ctx,frameX,top,frameW,frameH,radius);ctx.clip();
    ctx.fillStyle='#ffffff';ctx.fillRect(frameX,top,frameW,frameH);
    if(scene)cover(ctx,scene,frameX,top,frameW,frameH);
    ctx.restore();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=12;roundRect(ctx,frameX,top,frameW,frameH,radius);ctx.stroke();
    // Station stamp as a sticker in the upper right of the scene.
    if((kind==='station'||kind==='stamp')&&stationId){
        const got=count.has(stationId), sw=story?300:220, sh=sw*0.72, sx=frameX+frameW-sw-30, sy=top+30;
        ctx.save();ctx.translate(sx+sw/2,sy+sh/2);ctx.rotate(.06);
        ctx.fillStyle='#ffffff';roundRect(ctx,-sw/2-14,-sh/2-14,sw+28,sh+28,26);ctx.fill();
        const art=got&&stampArt[stationId]?await tryImage('assets/'+stampArt[stationId]+'.png'):null;
        if(art)ctx.drawImage(art,-sw/2,-sh/2,sw,sh);
        else{
            ctx.setLineDash([16,12]);ctx.strokeStyle=navy;ctx.lineWidth=5;roundRect(ctx,-sw/2,-sh/2,sw,sh,18);ctx.stroke();ctx.setLineDash([]);
            ctx.fillStyle=navy;ctx.font='900 '+(story?44:34)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
            ctx.fillText('待打卡',0,0);
        }
        ctx.restore();ctx.textAlign='left';ctx.textBaseline='alphabetic';
    }
    if(kind==='map'){
        const panelH=story?190:150, py=bottom-panelH-30;
        ctx.fillStyle='rgba(255,255,255,.94)';roundRect(ctx,frameX+30,py,frameW-60,panelH,36);ctx.fill();
        const xs=[260,540,820], ly=py+panelH*0.38;
        ctx.strokeStyle='#767dd4';ctx.lineWidth=14;ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(xs[0],ly);ctx.lineTo(xs[2],ly);ctx.stroke();
        for(const [i,station] of [...stations].reverse().entries()){
            ctx.fillStyle=count.has(station.id)?'#f957aa':'#ffffff';ctx.strokeStyle=navy;ctx.lineWidth=5;
            ctx.beginPath();ctx.arc(xs[i],ly,26,0,Math.PI*2);ctx.fill();ctx.stroke();
            ctx.fillStyle=navy;ctx.font='bold 32px system-ui';ctx.textAlign='center';ctx.fillText(station.name,xs[i],ly+(story?84:70));
        }
        ctx.textAlign='left';
    }
    // Travel companion in the lower left, as in the mockup.
    if(!photo){
        const buddy=await tryImage('assets/characters/'+(role||'green_explorer')+'/happy.png');
        const size=story?400:300;
        if(buddy&&kind!=='map')ctx.drawImage(buddy,frameX-10,bottom-size+30,size,size);
    }
    ctx.fillStyle=navy;ctx.font='bold 30px system-ui';
    ctx.fillText((day??'').replace(/^(\d{4})-(\d\d)-(\d\d)$/,'$1 年 $2 月 $3 日')+'・個人探索紀錄',left,h-(story?100:62));
}
