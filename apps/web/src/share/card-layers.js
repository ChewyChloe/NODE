// Share card as independent layers: paper, rail and doodles (art), photos, stickers and text.
// buildCard() only reads the user's own records; every text layer is either derived from them
// or typed by the user. drawLayers() composes the layers onto a canvas for preview and export.
import {collection,stations,stationById,placeById,taskProgress} from '../local/domain.js';

export const TEMPLATES=[['route','長卷路線'],['zine','拼貼手帳']];
export const KIND_TITLES={station:'站點探索紀錄',stamp:'印章收藏紀錄',today:'今日旅程紀錄',month:'沿線探索紀錄',
    task:'任務完成紀錄',map:'個人探索地圖',city:'我的小城市',journal:'照片日誌'};
const SCENES='assets/scenes/assets/';
const stationScene={yingge:'culture/pottery_workshop_v1',taipei:'railway/urban_rail_v2',zhongli:'railway/station_exterior_v2'};
const placeScene={ceramics:'culture/pottery_workshop_v1','yingge-walk':'culture/historic_street_v1'};
const stampArt={yingge:'assets/stamp-0.png',zhongli:'assets/stamp-1.png',taipei:'assets/stamp-2.png'};
const sceneOf=row=>SCENES+(placeScene[row?.place]??stationScene[row?.station]??'railway/train_window_v1')+'.png';
const PINK='#ff5c9a',BLUE='#5468e3',ORANGE='#ff8a3d',INK='#1c1a24',MUTED='#7d7768',NAVY='#1f2b7b';
const short=name=>(name??'').replace('車站','');
const md=date=>date?Number(date.slice(5,7))+'/'+Number(date.slice(8,10)):'';
const dotted=date=>date?date.replaceAll('-','.'):'';

export function cardFacts(data,{day,stationId}){
    const live=data.visits.filter(v=>v.origin!=='demo').sort((a,b)=>(b.at??b.date).localeCompare(a.at??a.date));
    const verified=collection(live);
    const month=day.slice(0,7);
    const unique=rows=>{const seen=new Set();return rows.filter(r=>{const k=r.place||r.station;if(seen.has(k))return false;seen.add(k);return true;});};
    const station=stationById(stationId)??stations[1];
    const lastAt=id=>live.find(v=>v.station===id&&v.origin==='device'&&v.kind==='visit');
    return {
        live,verified,month,M:Number(month.slice(5)),year:month.slice(0,4),station,
        stationVisit:lastAt(station.id),
        monthRows:unique(live.filter(v=>v.date.startsWith(month))),
        monthCount:live.filter(v=>v.date.startsWith(month)).length,
        todayRows:unique(live.filter(v=>v.date===day)),
        todayCount:live.filter(v=>v.date===day).length,
        tasksDone:taskProgress(data.visits,month).filter(t=>t.complete).length,
        corridor:stations.map(s=>({id:s.id,name:s.name,on:verified.has(s.id),at:lastAt(s.id)?.date??''}))
    };
}
const nameOf=row=>placeById(row.place)?.name??stationById(row.station)?.name??'';
const T=(id,text,x,y,size,opt={})=>({id,group:'text',type:'text',text,x,y,size,weight:opt.weight??800,color:opt.color??INK,
    align:opt.align??'left',font:opt.font??'sans',rot:opt.rot??0,movable:true});
const IMG=(id,src,x,y,w,h,opt={})=>({id,group:'photo',type:'image',src,x,y,w,h,shape:opt.shape??'blob',seed:opt.seed??7,rot:opt.rot??0,
    dim:opt.dim??false,movable:opt.movable??true,slot:true,label:opt.label??''});
const STK=(id,src,x,y,w,h,rot=0,label='')=>({id,group:'sticker',type:'sticker',src,x,y,w,h,rot,movable:true,label});
const DOO=(id,name,x,y,s,rot=0,color=INK)=>({id,group:'sticker',type:'doodle',name,x,y,s,rot,color,movable:true,label:{postmark:'郵戳',vase:'陶瓶',train:'小火車',sign:'站牌'}[name]});
const ART=(id,type,props)=>({id,group:'art',type,...props});

export function buildCard({template='route',format='story',kind='month',data,day,stationId,role='green_explorer'}){
    const f=cardFacts(data,{day,stationId});
    const story=format==='story';
    const H=story?1920:1080;
    const buddy=pose=>'assets/characters/'+(role||'green_explorer')+'/'+pose+'.png';
    const kicker='NODE 節點・'+(KIND_TITLES[kind]??'探索紀錄');
    const stationLine=f.stationVisit?'在這一站留下了足跡':'這一站還沒打卡';
    const layers=template==='zine'?zine(f,{story,H,kicker,stationLine,buddy}):route(f,{story,H,kicker,stationLine,buddy,kind});
    return {width:1080,height:H,layers};
}

function route(f,{story,H,kicker,stationLine,buddy,kind}){
    const L=[];
    L.push(ART('paper','paper',{color:'#f5f1e8',grid:true}));
    const s=story?1:.78;
    const rows=story?[540,810,1080,1350]:[330,610];
    const mid=(a,b)=>(a+b)/2;
    const segs=story?[
        {color:PINK,points:[[-40,rows[0]],[880,rows[0]],[1000,mid(rows[0],rows[1])],[880,rows[1]],[220,rows[1]]]},
        {color:BLUE,points:[[220,rows[1]],[80,mid(rows[1],rows[2])],[220,rows[2]],[880,rows[2]]]},
        {color:ORANGE,points:[[880,rows[2]],[1000,mid(rows[2],rows[3])],[880,rows[3]],[200,rows[3]],[100,rows[3]+130],[100,1600]]}
    ]:[
        {color:PINK,points:[[-40,rows[0]],[880,rows[0]],[1000,mid(rows[0],rows[1])],[880,rows[1]]]},
        {color:BLUE,points:[[880,rows[1]],[200,rows[1]],[90,rows[1]+110],[90,800]]}
    ];
    L.push(ART('rail','rail',{segments:segs,width:54*s}));
    L.push(ART('rail-dot','dot',{x:230,y:rows[0],r:22*s,color:PINK}));
    // Header
    L.push(T('kicker',kicker,540,story?92:64,story?28:24,{align:'center',weight:800,color:MUTED}));
    L.push(T('title-1',short(f.station.name)+' · '+f.M+' 月',540,story?200:140,story?92:70,{align:'center',weight:900}));
    if(story)L.push(T('title-2',KIND_TITLES[kind]??'沿線探索紀錄',540,story?300:0,92,{align:'center',weight:900}));
    // Section: station
    const y1=rows[0];
    L.push(T('st-line',stationLine,90,y1-(story?118:96),28*s,{weight:700,color:MUTED}));
    L.push(T('st-name',short(f.station.name),90,y1-(story?52:40),64*s,{weight:900}));
    L.push(IMG('img-station',SCENES+(stationScene[f.station.id]??'railway/station_exterior_v2')+'.png',560,y1,270*s,230*s,{seed:3,rot:-.04,label:f.station.name}));
    if(f.stationVisit&&stampArt[f.station.id])L.push(STK('stamp',stampArt[f.station.id],455,y1-110*s,150*s,100*s,-.16,'站點印章'));
    L.push(STK('buddy',buddy('happy'),810,y1-70*s,170*s,170*s,-.06,'旅伴'));
    L.push(DOO('postmark-1','postmark',960,y1-120*s,90*s,.1,MUTED));
    // Section: month
    const y2=rows[1];
    L.push(T('mo-title',f.M+' 月探索',story?90:830,y2-(story?112:120),44*s,{align:story?'left':'right',weight:900}));
    L.push(T('mo-count',f.monthCount+' 筆探索紀錄',story?90:830,y2-(story?70:84),28*s,{align:story?'left':'right',weight:700,color:BLUE}));
    const two=f.monthRows.slice(0,2);
    if(!two.length)L.push(T('mo-empty','本月還沒有紀錄',540,y2+90*s,30*s,{align:'center',weight:700,color:MUTED}));
    two.forEach((row,i)=>{
        const x=two.length===1?540:(i?650:400);
        L.push(IMG('img-mo-'+i,sceneOf(row),x,y2,210*s,190*s,{seed:11+i,rot:i?.05:-.05,label:nameOf(row)}));
        L.push(T('mo-cap-'+i,nameOf(row),x,y2+(story?140:118),28*s,{align:'center',weight:900}));
        L.push(T('mo-date-'+i,md(row.date)+(row.origin==='device'?'':'・自行記錄'),x,y2+(story?176:146),22*s,{align:'center',weight:700,color:MUTED,font:'mono'}));
    });
    if(story){
        // Section: corridor
        const y3=rows[2];
        L.push(T('map-title','沿線地圖',230,y3+130,44,{weight:900}));
        L.push(T('map-count',f.verified.size+' 個已打卡站點',230,y3+176,28,{weight:700,color:BLUE}));
        const last=f.corridor.filter(c=>c.on).sort((a,b)=>b.at.localeCompare(a.at))[0]??f.corridor[2];
        L.push(IMG('img-map',SCENES+stationScene[last.id]+'.png',640,y3+20,190,170,{seed:21,rot:.04,dim:!last.on,label:last.name}));
        L.push(T('map-cap',last.name,640,y3+140,28,{align:'center',weight:900}));
        L.push(T('map-state',last.on?'已打卡':'未打卡',640,y3+176,22,{align:'center',weight:700,color:MUTED,font:'mono'}));
        L.push(DOO('train','train',900,y3+60,150,-.45,INK));
            // Section: today
        const y4=rows[3];
        L.push(T('td-title','今日旅程',230,y4+130,44,{weight:900}));
        L.push(T('td-count',f.todayCount+' 筆探索紀錄',230,y4+176,28,{weight:700,color:ORANGE}));
        L.push(IMG('img-today',f.todayRows[0]?sceneOf(f.todayRows[0]):SCENES+'railway/train_window_v1.png',640,y4+130,290,250,{seed:31,rot:-.03,label:f.todayRows[0]?nameOf(f.todayRows[0]):'今日旅程'}));
        L.push(STK('buddy-2',buddy('walking'),850,y4+210,150,150,.05,'旅伴（走路）'));
        L.push(DOO('postmark-2','postmark',940,y4-40,80,-.2,MUTED));
    }
    // Footer: dates and a small corridor map
    const fy=story?1650:830;
    L.push(ART('footer-rule','line',{points:[[80,fy],[1000,fy]],color:'#cfc6b4',width:3}));
    L.push(T('ft-title',f.M+' 月足跡回顧',90,fy+(story?70:56),40*s,{weight:900}));
    const dates=[...new Set(f.live.filter(v=>v.date.startsWith(f.month)).map(v=>v.date))].slice(0,story?3:2).reverse();
    if(!dates.length)L.push(T('ft-empty','這個月還沒有紀錄',130,fy+(story?130:104),28*s,{weight:700,color:MUTED,font:'mono'}));
    dates.forEach((date,i)=>{
        const y=fy+(story?130:104)+i*(story?58:46);
        L.push(ART('ft-dot-'+i,'dot',{x:110,y:y-9*s,r:11*s,color:[PINK,BLUE,ORANGE][i%3],ring:true}));
        L.push(T('ft-date-'+i,dotted(date),140,y,28*s,{weight:700,font:'mono'}));
    });
    L.push(ART('minimap','minimap',{x:600,y:fy+30,w:400,h:story?220:200,stations:f.corridor,colors:[PINK,BLUE,ORANGE]}));
    return L;
}

function zine(f,{story,H,kicker,stationLine,buddy}){
    const L=[];
    const k=story?1:.56;
    L.push(ART('paper','paper',{color:'#efe9dc',grid:false}));
    const heroH=story?1010:520;
    L.push(IMG('img-hero',SCENES+'railway/train_window_v1.png',540,heroH/2,1080,heroH,{shape:'rect',movable:false,label:'主照片'}));
    // Title on torn paper with tape
    const ty=story?150:92;
    L.push(ART('strip-title','paperPiece',{x:540,y:ty,w:1010,h:story?200:130,rot:-.012,color:'#f1ead8'}));
    L.push(ART('tape-1','tape',{x:90,y:ty-(story?92:60),w:150,h:44,rot:-.42}));
    L.push(ART('tape-2','tape',{x:990,y:ty-(story?86:56),w:150,h:44,rot:.38}));
    L.push(T('zine-kicker',kicker.replace('・','・')+'・'+f.year,540,ty-(story?58:38),story?28:20,{align:'center',weight:800,font:'mono'}));
    L.push(T('zine-title',short(f.station.name)+' // '+f.M+'月 // 沿線',540,ty+(story?50:32),story?108:72,{align:'center',weight:900}));
    // White paint with handwritten-style notes over the photo
    const px=story?340:300, py=story?600:330;
    L.push(ART('paint','paint',{x:px,y:py,rx:story?250:180,ry:story?300:150,seed:5}));
    const lines=story?[
        ['z-l1',stationLine,px,py-190,40],
        ['z-l2',f.M+' 月・'+short(f.station.name),px-20,py-80,48],
        ['z-l3',f.verified.size+' 個打卡站點',px,py+10,42],
        ['z-l4','/ 沿線漫遊',px+10,py+74,42],
        ['z-l5','慢慢走也算前進',px+30,py+200,34]
    ]:[
        ['z-l1',stationLine,px,py-50,32],
        ['z-l3',f.verified.size+' 個打卡站點',px,py+10,32],
        ['z-l5','慢慢走也算前進',px,py+70,26]
    ];
    for(const [id,text,x,y,size] of lines)L.push(T(id,text,x,y,size,{align:'center',weight:800,color:NAVY,rot:-.04}));
    L.push(DOO('vase','vase',story?900:930,story?420:250,story?110:80,0,'#ffffff'));
    // Film strip of the three corridor stations
    const fy=story?1040:540, fh=story?300:240;
    L.push(ART('film','film',{x:0,y:fy,w:1080,h:fh}));
    stations.forEach((st,i)=>{
        const c=f.corridor.find(c=>c.id===st.id);
        L.push(IMG('img-film-'+i,SCENES+stationScene[st.id]+'.png',190+i*350,fy+fh/2,320,fh-90*k-20,{shape:'rect',seed:41+i,dim:!c.on,label:st.name}));
        L.push(ART('tape-film-'+i,'paperPiece',{x:180+i*350,y:fy+fh+(story?8:4),w:190,h:story?58:46,rot:(i-1)*.03,color:'#efe3c4'}));
        L.push(T('film-l'+i,'0'+(i+1)+' '+short(st.name),180+i*350,fy+fh+(story?20:14),story?32:26,{align:'center',weight:900}));
    });
    // Bottom: today on paper, route card with the companion
    const by=story?1380:820;
    L.push(ART('ground','ground',{x:0,y:by,w:1080,h:H-by,color:'#8ea66c'}));
    L.push(ART('paper-today','paperPiece',{x:story?300:280,y:story?1640:950,w:story?540:520,h:story?440:200,rot:-.01,color:'#f3ecdc'}));
    if(story){
        L.push(T('td-big-1','今日',70,1610,130,{weight:900}));
        L.push(T('td-big-2','旅程',70,1760,130,{weight:900}));
        L.push(T('td-count',f.todayCount+' 筆探索紀錄',345,1560,34,{weight:900}));
        L.push(T('td-sub','/ 繼續往前走',345,1612,30,{weight:800}));
    }else{
        L.push(T('td-big-1','今日旅程',50,975,64,{weight:900}));
        L.push(T('td-count',f.todayCount+' 筆探索紀錄',50,1030,32,{weight:800}));
    }
    L.push(ART('paper-route','paperPiece',{x:story?800:810,y:story?1650:950,w:story?470:500,h:story?400:200,rot:.02,color:'#f7f1e3'}));
    L.push(ART('route-map','minimap',{x:story?590:580,y:story?1500:870,w:story?420:460,h:story?260:150,stations:f.corridor,colors:[INK,INK,INK]}));
    L.push(STK('buddy',buddy('happy'),story?720:690,story?1720:990,story?130:90,story?130:90,0,'旅伴'));
    if(!f.todayCount&&story){
        L.push(ART('bubble','bubble',{x:850,y:1520,w:250,h:100}));
        L.push(T('bubble-text','今天還沒有紀錄',850,1530,28,{align:'center',weight:800}));
    }
    L.push(T('zine-date',dotted(f.live[0]?.date)||'',story?1000:1040,story?1830:1050,story?28:22,{align:'right',weight:700,font:'mono'}));
    return L;
}

// Edits are kept apart from the generated layers, so the same records can be re-laid out.
export function applyEdits(layers,edits={},added=[]){
    return [...layers,...added].map(layer=>({...layer,...(edits[layer.id]??{})}));
}

// ---------- drawing ----------
const FONTS={sans:'"PingFang TC","Noto Sans TC","Round",system-ui,sans-serif',mono:'ui-monospace,"SFMono-Regular","Courier New",monospace'};
function seeded(n){let s=n;return ()=>(s=(s*16807)%2147483647)/2147483647;}
function blobPath(ctx,rx,ry,seed,rough=.1,n=14){
    const rand=seeded(seed);const pts=[];
    for(let i=0;i<n;i++){const a=i/n*Math.PI*2,r=1+(rand()-.5)*rough*2;pts.push([Math.cos(a)*rx*r,Math.sin(a)*ry*r]);}
    const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2];
    ctx.beginPath();let m=mid(pts[n-1],pts[0]);ctx.moveTo(...m);
    for(let i=0;i<n;i++){const nx=mid(pts[i],pts[(i+1)%n]);ctx.quadraticCurveTo(pts[i][0],pts[i][1],nx[0],nx[1]);}
    ctx.closePath();
}
function catmull(points,steps=30){
    const out=[];
    for(let i=0;i<points.length-1;i++){
        const p0=points[Math.max(0,i-1)],p1=points[i],p2=points[i+1],p3=points[Math.min(points.length-1,i+2)];
        for(let t=0;t<1;t+=1/steps){
            const t2=t*t,t3=t2*t,f=(a,b,c,d)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t2+(-a+3*b-3*c+d)*t3);
            out.push([f(p0[0],p1[0],p2[0],p3[0]),f(p0[1],p1[1],p2[1],p3[1])]);
        }
    }
    out.push(points.at(-1));return out;
}
function cover(ctx,img,x,y,w,h){
    const sc=Math.max(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*sc,ih=img.naturalHeight*sc;
    ctx.imageSmoothingQuality='high';ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
}
function grain(ctx,w,h,seed=9,density=800){
    const rand=seeded(seed);
    for(let i=0;i<w*h/density;i++){ctx.fillStyle=rand()>.5?'rgba(60,45,25,.06)':'rgba(255,255,255,.22)';ctx.fillRect(rand()*w,rand()*h,1.8,1.8);}
}
function tornRect(ctx,w,h,seed){
    const rand=seeded(seed);ctx.beginPath();ctx.moveTo(-w/2,-h/2);
    for(let x=-w/2;x<=w/2;x+=16)ctx.lineTo(x,-h/2+(rand()-.5)*8);
    for(let y=-h/2;y<=h/2;y+=16)ctx.lineTo(w/2+(rand()-.5)*6,y);
    for(let x=w/2;x>=-w/2;x-=16)ctx.lineTo(x,h/2+(rand()-.5)*8);
    for(let y=h/2;y>=-h/2;y-=16)ctx.lineTo(-w/2+(rand()-.5)*6,y);
    ctx.closePath();
}
function doodle(ctx,{name,s,color}){
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=Math.max(2,s*.035);ctx.lineCap='round';ctx.lineJoin='round';
    const r=s/2;
    if(name==='postmark'){
        ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();
        ctx.beginPath();ctx.arc(0,0,r*.72,0,Math.PI*2);ctx.stroke();
        ctx.font='800 '+Math.round(r*.34)+'px '+FONTS.mono;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('NODE',0,0);
        for(let i=0;i<3;i++){ctx.beginPath();for(let x=0;x<=s*1.1;x+=s*.1)ctx.lineTo(r+s*.15+x,-r*.4+i*r*.4+Math.sin(x/s*12)*s*.04);ctx.stroke();}
    }else if(name==='vase'){
        ctx.beginPath();ctx.moveTo(-r*.25,-r);ctx.lineTo(r*.25,-r);ctx.quadraticCurveTo(r*.2,-r*.6,r*.6,-r*.1);
        ctx.quadraticCurveTo(r*.85,r*.6,r*.35,r);ctx.lineTo(-r*.35,r);ctx.quadraticCurveTo(-r*.85,r*.6,-r*.6,-r*.1);
        ctx.quadraticCurveTo(-r*.2,-r*.6,-r*.25,-r);ctx.stroke();
        ctx.beginPath();for(let x=-r*.62;x<=r*.62;x+=r*.08)ctx.lineTo(x,r*.15+Math.sin(x/r*9)*r*.08);ctx.stroke();
        ctx.beginPath();ctx.ellipse(r*1.1,r*.75,r*.32,r*.22,0,0,Math.PI);ctx.stroke();
    }else if(name==='train'){
        ctx.beginPath();ctx.moveTo(-r*1.4,r*.5);ctx.lineTo(r*1.4,r*.5);ctx.stroke();
        for(let x=-r*1.3;x<=r*1.3;x+=r*.25){ctx.beginPath();ctx.moveTo(x,r*.42);ctx.lineTo(x,r*.62);ctx.stroke();}
        ctx.beginPath();ctx.moveTo(-r*1.1,r*.3);ctx.lineTo(r*.9,r*.3);ctx.quadraticCurveTo(r*1.25,r*.3,r*1.2,-r*.1);ctx.lineTo(r*.9,-r*.45);ctx.lineTo(-r*1.1,-r*.45);ctx.closePath();ctx.stroke();
        for(let i=0;i<4;i++)ctx.strokeRect(-r*.95+i*r*.45,-r*.32,r*.3,r*.24);
    }else if(name==='sign'){
        ctx.beginPath();ctx.moveTo(0,-r*.1);ctx.lineTo(0,r*1.2);ctx.stroke();
        ctx.strokeRect(-r*.45,-r*1.1,r*.9,r*.9);
        ctx.beginPath();ctx.moveTo(0,-r*.95);ctx.lineTo(-r*.3,-r*.4);ctx.lineTo(r*.3,-r*.4);ctx.closePath();ctx.stroke();
    }
}
export function textFont(layer){return layer.weight+' '+Math.round(layer.size)+'px '+(FONTS[layer.font]??FONTS.sans);}
// Box of a layer in card coordinates, for hit-testing and the selection outline.
export function layerBox(ctx,layer){
    if(layer.type==='text'){
        ctx.font=textFont(layer);const w=ctx.measureText(layer.text||' ').width;
        const x=layer.align==='center'?layer.x-w/2:layer.align==='right'?layer.x-w:layer.x;
        return {x:x-8,y:layer.y-layer.size*.95,w:w+16,h:layer.size*1.25};
    }
    const w=layer.type==='doodle'?layer.s*1.6:layer.w,h=layer.type==='doodle'?layer.s*1.3:layer.h;
    return {x:layer.x-w/2,y:layer.y-h/2,w,h};
}
export async function loadImages(layers,cache=new Map()){
    await Promise.all(layers.filter(l=>l.src&&!cache.has(l.src)).map(async l=>{
        const img=new Image();img.src=l.src;
        try{await img.decode();cache.set(l.src,img);}catch{cache.set(l.src,null);}
    }));
    return cache;
}
export function drawLayers(ctx,card,layers,images,{selected=null}={}){
    const {width:W,height:H}=card;
    for(const layer of layers){
        if(layer.hidden)continue;
        ctx.save();
        if(layer.type==='paper'){
            ctx.fillStyle=layer.color;ctx.fillRect(0,0,W,H);
            if(layer.grid){ctx.strokeStyle='rgba(180,160,130,.16)';ctx.lineWidth=1.5;for(let x=0;x<W;x+=54){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}for(let y=0;y<H;y+=54){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}}
        }else if(layer.type==='rail'){
            ctx.lineCap='round';ctx.lineJoin='round';
            for(const seg of layer.segments){
                const pts=catmull(seg.points);
                ctx.strokeStyle=seg.color;ctx.lineWidth=layer.width;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();
                ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=Math.max(3,layer.width*.08);
                let acc=0;
                for(let i=1;i<pts.length;i++){
                    const [x0,y0]=pts[i-1],[x1,y1]=pts[i],d=Math.hypot(x1-x0,y1-y0);acc+=d;
                    if(acc<layer.width*.42)continue;acc=0;
                    const a=Math.atan2(y1-y0,x1-x0),nx=-Math.sin(a)*layer.width*.32,ny=Math.cos(a)*layer.width*.32;
                    ctx.beginPath();ctx.moveTo(x1-nx,y1-ny);ctx.lineTo(x1+nx,y1+ny);ctx.stroke();
                }
            }
        }else if(layer.type==='dot'){
            ctx.fillStyle=layer.ring?'#fff':layer.color;ctx.strokeStyle=layer.color;ctx.lineWidth=layer.r*.4;
            ctx.beginPath();ctx.arc(layer.x,layer.y,layer.r,0,Math.PI*2);ctx.fill();ctx.stroke();
            if(!layer.ring){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(layer.x,layer.y,layer.r*.45,0,Math.PI*2);ctx.fill();}
        }else if(layer.type==='line'){
            ctx.strokeStyle=layer.color;ctx.lineWidth=layer.width;ctx.beginPath();layer.points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();
        }else if(layer.type==='image'){
            const img=images.get(layer.src);
            ctx.translate(layer.x,layer.y);ctx.rotate(layer.rot);
            if(layer.shape==='blob'){
                ctx.shadowColor='rgba(40,30,15,.22)';ctx.shadowBlur=26;ctx.shadowOffsetY=10;
                ctx.fillStyle='#fff';blobPath(ctx,layer.w/2+12,layer.h/2+12,layer.seed);ctx.fill();ctx.shadowColor='transparent';
                blobPath(ctx,layer.w/2,layer.h/2,layer.seed);ctx.clip();
            }else{ctx.beginPath();ctx.rect(-layer.w/2,-layer.h/2,layer.w,layer.h);ctx.clip();}
            ctx.fillStyle='#ddd4c2';ctx.fillRect(-layer.w/2,-layer.h/2,layer.w,layer.h);
            if(layer.dim)ctx.filter='grayscale(1) opacity(.7)';
            if(img)cover(ctx,img,-layer.w/2,-layer.h/2,layer.w,layer.h);
        }else if(layer.type==='sticker'){
            const img=images.get(layer.src);
            ctx.translate(layer.x,layer.y);ctx.rotate(layer.rot);
            ctx.shadowColor='rgba(40,30,15,.2)';ctx.shadowBlur=14;ctx.shadowOffsetY=6;
            if(img)ctx.drawImage(img,-layer.w/2,-layer.h/2,layer.w,layer.h);
        }else if(layer.type==='doodle'){
            ctx.translate(layer.x,layer.y);ctx.rotate(layer.rot);doodle(ctx,layer);
        }else if(layer.type==='paint'){
            ctx.translate(layer.x,layer.y);
            ctx.fillStyle='#fbfaf6';blobPath(ctx,layer.rx,layer.ry,layer.seed,.16,26);ctx.fill();
            ctx.strokeStyle='rgba(0,0,0,.06)';ctx.lineWidth=3;
            const rand=seeded(layer.seed+3);
            for(let i=0;i<40;i++){const y=(rand()-.5)*layer.ry*1.6,x=(rand()-.5)*layer.rx*1.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand()*60,y+(rand()-.5)*10);ctx.stroke();}
        }else if(layer.type==='paperPiece'){
            ctx.translate(layer.x,layer.y);ctx.rotate(layer.rot);
            ctx.shadowColor='rgba(40,30,15,.22)';ctx.shadowBlur=18;ctx.shadowOffsetY=6;
            ctx.fillStyle=layer.color;tornRect(ctx,layer.w,layer.h,Math.round(layer.x+layer.y));ctx.fill();
        }else if(layer.type==='tape'){
            ctx.translate(layer.x,layer.y);ctx.rotate(layer.rot);ctx.fillStyle='rgba(226,214,180,.82)';ctx.fillRect(-layer.w/2,-layer.h/2,layer.w,layer.h);
        }else if(layer.type==='film'){
            ctx.fillStyle='#17161b';ctx.fillRect(layer.x,layer.y,layer.w,layer.h);
            ctx.fillStyle='#f2efe6';
            for(let x=layer.x+14;x<layer.x+layer.w;x+=44){ctx.fillRect(x,layer.y+12,22,16);ctx.fillRect(x,layer.y+layer.h-28,22,16);}
        }else if(layer.type==='ground'){
            ctx.fillStyle=layer.color;ctx.fillRect(layer.x,layer.y,layer.w,layer.h);
            ctx.translate(layer.x,layer.y);grain(ctx,layer.w,layer.h,4,500);
        }else if(layer.type==='bubble'){
            ctx.translate(layer.x,layer.y);ctx.fillStyle='#fff';ctx.strokeStyle=INK;ctx.lineWidth=3;
            ctx.beginPath();ctx.ellipse(0,0,layer.w/2,layer.h/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();
            ctx.beginPath();ctx.moveTo(-layer.w*.2,layer.h*.42);ctx.lineTo(-layer.w*.34,layer.h*.8);ctx.lineTo(-layer.w*.04,layer.h*.48);ctx.fill();
        }else if(layer.type==='minimap'){
            const {x,y,w,h,stations:list}=layer;
            const pts=[[x+w*.08,y+h*.78],[x+w*.5,y+h*.62],[x+w*.92,y+h*.18]];
            const path=catmull([[x,y+h*.9],...pts,[x+w,y+h*.05]]);
            ctx.strokeStyle=INK;ctx.lineWidth=4;ctx.setLineDash([2,10]);ctx.lineCap='round';
            ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();ctx.setLineDash([]);
            const order=[...list].reverse();
            order.forEach((st,i)=>{
                const [px,py]=pts[i];
                ctx.fillStyle=st.on?layer.colors[i]:'#fff';ctx.strokeStyle=INK;ctx.lineWidth=4;
                ctx.beginPath();ctx.arc(px,py,14,0,Math.PI*2);ctx.fill();ctx.stroke();
                ctx.fillStyle=INK;ctx.font='800 24px '+FONTS.sans;ctx.textAlign=i===2?'right':'center';ctx.textBaseline='alphabetic';
                ctx.fillText(st.name,i===2?px-24:px,i===2?py+8:py+46);
            });
        }else if(layer.type==='text'&&layer.text){
            ctx.translate(layer.x,layer.y);ctx.rotate(layer.rot);
            ctx.font=textFont(layer);ctx.fillStyle=layer.color;ctx.textAlign=layer.align;ctx.textBaseline='alphabetic';
            ctx.fillText(layer.text,0,0);
        }
        ctx.restore();
        if(layer.type==='paper')grain(ctx,W,H);
    }
    const sel=selected&&layers.find(l=>l.id===selected&&!l.hidden);
    if(sel){
        const b=layerBox(ctx,sel);
        ctx.save();ctx.strokeStyle='#ff8600';ctx.lineWidth=4;ctx.setLineDash([16,10]);ctx.strokeRect(b.x,b.y,b.w,b.h);ctx.restore();
    }
}
