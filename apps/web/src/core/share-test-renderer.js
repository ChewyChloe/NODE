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
const FONT='"Noto Sans TC","PingFang TC",system-ui,sans-serif';
const MONO='ui-monospace,"SFMono-Regular","Courier New",monospace';
const INK='#1a1822', PAPER='#f3efe6';
const ACCENT={station:'#ff4f93',stamp:'#ff4f93',today:'#ff7a33',month:'#4457e0',task:'#ff4f93',map:'#4457e0',city:'#35a463',journal:'#ff7a33'};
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
        ctx.fillStyle=rand()>.5?'rgba(40,30,20,.06)':'rgba(255,255,255,.2)';
        ctx.fillRect(rand()*w,rand()*h,1.8,1.8);
    }
}
// Organic closed shape: no straight edge anywhere.
function blob(ctx,cx,cy,rx,ry,rand,rough=.12,points=16){
    const pts=[];
    for(let i=0;i<points;i++){
        const a=i/points*Math.PI*2, r=1+(rand()-.5)*rough*2;
        pts.push([cx+Math.cos(a)*rx*r,cy+Math.sin(a)*ry*r]);
    }
    ctx.beginPath();
    const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
    let m=mid(pts[points-1],pts[0]);ctx.moveTo(m[0],m[1]);
    for(let i=0;i<points;i++){const q=pts[i],n=mid(q,pts[(i+1)%points]);ctx.quadraticCurveTo(q[0],q[1],n[0],n[1]);}
    ctx.closePath();
}
// Catmull-Rom curve sampled into points with running length.
function curve(points,steps=40){
    const out=[];
    for(let i=0;i<points.length-1;i++){
        const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)];
        for(let t=0;t<1;t+=1/steps){
            const t2=t*t,t3=t2*t;
            const f=(a,b,c,d)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
            out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);
        }
    }
    out.push(points.at(-1));
    let len=0;out[0][2]=0;
    for(let i=1;i<out.length;i++){len+=Math.hypot(out[i][0]-out[i-1][0],out[i][1]-out[i-1][1]);out[i][2]=len;}
    return out;
}
function at(path,f){
    const target=path.at(-1)[2]*f;
    const i=Math.max(1,path.findIndex(p=>p[2]>=target));
    const [x,y]=path[i],[px,py]=path[i-1];
    return {x,y,angle:Math.atan2(y-py,x-px)};
}
// Hand-laid word: each character tilts and hops a little, like cut letters glued down.
function handWord(ctx,word,x,y,size,color,rand,{spread=.9}={}){
    ctx.save();ctx.fillStyle=color;ctx.textBaseline='alphabetic';ctx.textAlign='left';
    ctx.font='900 '+size+'px '+FONT;
    let cx=x;
    for(const ch of [...word]){
        const w=ctx.measureText(ch).width;
        ctx.save();ctx.translate(cx+w/2,y+(rand()-.5)*size*.16);ctx.rotate((rand()-.5)*.26);
        ctx.fillText(ch,-w/2,0);ctx.restore();
        cx+=w*spread;
    }
    ctx.restore();
    return cx-x;
}
// Memorial card drawn only from the user's own records; no sample numbers or placeholder copy.
// Nothing sits in a box: a hand-drawn railway winds through the page and off its edges, each
// real record hangs on it as an organic cut-out, and the type is laid by hand.
export async function renderTestShare(canvas,kind,themeLabel,desc,count,objects,privatePhoto,{stationId,day,role,frames=[],headline,lines=[]}={}) {
    const ctx=canvas.getContext('2d');
    const h=canvas.height, story=h>1080;
    const S=v=>story?v:v*0.56;
    const Y=v=>story?v:v*0.5625;
    const accent=ACCENT[kind]??'#ff4f93';
    const rand=seeded(29);
    ctx.fillStyle=PAPER;ctx.fillRect(0,0,1080,h);
    const images=await Promise.all(frames.map(f=>f.photo&&privatePhoto?tryImage(privatePhoto):tryImage(f.scene?sceneDir+f.scene+'.png':null)));
    const photoMode=kind==='journal'&&privatePhoto;
    // 1. Railway ribbon, entering from the left edge and leaving off the bottom.
    const path=curve([[-120,Y(620)],[520,Y(560)],[960,Y(860)],[620,Y(1180)],[140,Y(1260)],[260,Y(1640)],[1200,Y(1720)]].map(([x,y])=>[x,y]));
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle=accent;ctx.globalAlpha=.9;ctx.lineWidth=S(64);
    ctx.beginPath();path.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
    ctx.globalAlpha=1;ctx.strokeStyle=PAPER;ctx.lineWidth=S(5);
    for(let d=0;d<path.at(-1)[2];d+=S(34)){
        const p=at(path,d/path.at(-1)[2]), nx=-Math.sin(p.angle), ny=Math.cos(p.angle), r=S(20);
        ctx.beginPath();ctx.moveTo(p.x-nx*r,p.y-ny*r);ctx.lineTo(p.x+nx*r,p.y+ny*r);ctx.stroke();
    }
    ctx.restore();
    // 3. White paint blob with the subtitle written on it.
    ctx.save();ctx.translate(story?330:300,Y(story?175:170));ctx.rotate(-.05);
    ctx.fillStyle='#ffffff';blob(ctx,0,0,S(300),S(84),rand,.18,22);ctx.fill();
    ctx.fillStyle=accent;ctx.font='900 '+Math.round(S(52))+'px '+FONT;ctx.textAlign='center';ctx.textBaseline='middle';
    const [sub]=fitShareTitle(desc[1]??'',v=>ctx.measureText(v).width,S(520),1);
    ctx.fillText(sub,0,0);
    ctx.restore();
    // 2. Headline laid by hand across the top, running off the right edge.
    const word=headline||desc[0];
    let size=S(380);
    ctx.font='900 '+size+'px '+FONT;
    const natural=[...word].reduce((a,c)=>a+ctx.measureText(c).width*.9,0);
    if(natural>1180)size*=1180/natural;
    handWord(ctx,word,S(40),Y(story?610:600),size,INK,rand);
    // 4. Each record hangs on the line as an organic cut-out with a handwritten label.
    const spots=story?[.24,.5,.8]:[.22,.52,.82];
    const used=frames.slice(0,3);
    const single=used.length===1;
    for(const [i,frame] of used.entries()){
        const f=single?.52:spots[i];
        const p=at(path,f);
        const r=S(single?300:200);
        const cx=p.x+(single?0:(i%2?-1:1)*S(30)), cy=p.y;
        const tilt=(rand()-.5)*.3;
        ctx.save();ctx.translate(cx,cy);ctx.rotate(tilt);
        ctx.shadowColor='rgba(30,20,10,.25)';ctx.shadowBlur=S(30);ctx.shadowOffsetY=S(12);
        ctx.fillStyle='#ffffff';blob(ctx,0,0,r+S(14),r*.86+S(14),seeded(40+i),.1,14);ctx.fill();
        ctx.shadowColor='transparent';
        ctx.save();blob(ctx,0,0,r,r*.86,seeded(40+i),.1,14);ctx.clip();
        ctx.fillStyle='#ddd5c6';ctx.fillRect(-r,-r,r*2,r*2);
        if(frame.dim)ctx.filter='grayscale(1)';
        if(images[i])cover(ctx,images[i],-r,-r*.86,r*2,r*1.72);
        ctx.restore();ctx.restore();
        // label beside the cut-out, on whichever side has room, never off the page
        ctx.font='900 '+Math.round(S(40))+'px '+FONT;
        const labelW=Math.max(ctx.measureText(frame.caption??'').width,S(160));
        const onRight=cx+r*.55+labelW<1080-S(40);
        const lx=onRight?cx+r*.55:Math.max(cx-r*.55,labelW+S(40));
        const ly=Math.min(cy+r*.86+S(46),h-S(90));
        ctx.save();ctx.translate(lx,ly);ctx.rotate(onRight?-.06:.06);
        ctx.fillStyle=PAPER;blob(ctx,(onRight?1:-1)*labelW/2,S(6),labelW/2+S(26),S(frame.note?66:42),seeded(70+i),.1,14);ctx.fill();
        ctx.fillStyle=INK;ctx.textAlign=onRight?'left':'right';ctx.textBaseline='alphabetic';
        ctx.fillText(frame.caption??'',0,0);
        if(frame.note){ctx.font='700 '+Math.round(S(28))+'px '+MONO;ctx.fillStyle=accent;ctx.fillText(frame.note,0,S(40));}
        ctx.restore();
        if(frame.stamp){
            const art=frame.got&&stampArt[frame.stamp]?await tryImage('assets/'+stampArt[frame.stamp]+'.png'):null;
            const sw=S(230), sh=sw*.66;
            ctx.save();ctx.translate(cx-r*.75,cy-r*.7);ctx.rotate(-.22);
            ctx.shadowColor='rgba(30,20,10,.3)';ctx.shadowBlur=S(16);ctx.shadowOffsetY=S(6);
            if(art)ctx.drawImage(art,-sw/2,-sh/2,sw,sh);
            else{ctx.fillStyle='#fff';blob(ctx,0,0,sw*.5,sh*.5,rand,.15,12);ctx.fill();ctx.shadowColor='transparent';
                ctx.fillStyle=INK;ctx.font='900 '+Math.round(sw*.17)+'px '+FONT;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('待打卡',0,0);}
            ctx.restore();
        }
    }
    // 5. Companion perches on the line beside the headline, half off the right edge.
    if(!photoMode){
        const buddy=await tryImage('assets/characters/'+(role||'green_explorer')+'/happy.png');
        const b=S(380);
        if(buddy){ctx.save();ctx.translate(1080-b*.32,Y(story?610:600)-b*.2);ctx.rotate(-.14);ctx.drawImage(buddy,-b/2,-b/2,b,b);ctx.restore();}
    }
    // 6. Brand and date written loosely in the corners.
    ctx.save();ctx.translate(S(56),Y(story?70:62));ctx.rotate(-.03);
    ctx.fillStyle=INK;ctx.font='900 '+Math.round(S(30))+'px '+FONT;ctx.textAlign='left';ctx.textBaseline='alphabetic';
    ctx.fillText('NODE 節點 · '+themeLabel,0,0);ctx.restore();
    ctx.save();ctx.translate(1080-S(56),h-S(40));ctx.rotate(-.04);
    ctx.fillStyle=INK;ctx.font='700 '+Math.round(S(26))+'px '+MONO;ctx.textAlign='right';
    ctx.fillText((day??'').replaceAll('-','.'),0,0);ctx.restore();
    grain(ctx,1080,h);
}
