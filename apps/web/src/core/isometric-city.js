import {cityArt} from './city-art.js';
import {action,node} from '../local/ui.js';
import {icon} from '../icons.js';

export function project(x,y){return {x:(x-y)*32,y:(x+y)*16};}
export function unproject(x,y){return {x:x/64+y/32,y:y/32-x/64};}
export function canPlace(rows,id,x,y,footprint,size=3){
    if(![x,y,...footprint].every(Number.isInteger)||footprint.some(n=>n<1))return false;
    const [w,h]=footprint;
    return x>=0&&y>=0&&x+w<=size&&y+h<=size&&!rows.some(row=>row.id!==id&&
        x<row.x+row.footprint[0]&&x+w>row.x&&y<row.y+row.footprint[1]&&y+h>row.y);
}
export function depth(row){return row.x+row.y+row.footprint[0]+row.footprint[1];}

export const cityScenes=['鐵道車站小鎮','鶯歌陶藝街區','河岸休閒公園'];
const lots=[
    ...Array.from({length:9},(_,slot)=>({x:1+slot%3*2,y:1+Math.floor(slot/3)*2})),
    ...[1,3,5,8].map(y=>({x:9,y})),...[1,3,5].map(x=>({x,y:8}))
];
const layouts=[
    [['buildings.station',5,0],['scene.platform',6,2],['transportation.train',7,2],
     ['buildings.bookstore',2,0],['buildings.cafe',3,0],['buildings.bakery',0,4],
     ['buildings.convenience-store',1,4],['transportation.bus-shelter',0,2],['transportation.stop-sign',1,2],
     ['nature.tree',0,0],['nature.flowerbed',3,6],['furniture.lamp',4,2],['furniture.bench',2,5]],
    [['buildings.pottery-workshop',0,0],['buildings.old-street-shop',3,0],['buildings.historic-house',4,0],
     ['buildings.local-market',0,5],['buildings.culture-exhibition-hall',5,4],
     ['buildings.tea-house',3,5],['furniture.parasol',3,6],['furniture.lamp',2,2],
     ['nature.cherry-blossom',6,0],['nature.flowerbed',5,2],['nature.shrub',7,5]],
    [['buildings.tea-house',1,0],['buildings.tourist-service-center',3,0],['buildings.cafe',8,4],
     ['nature.tree',4,1],['nature.tree',0,1],['nature.small-tree',0,4],['nature.flowerbed',4,7],
     ['nature.cherry-blossom',8,1],['nature.cherry-blossom',5,5],['nature.shrub',6,0],
     ['nature.shrub',0,7],['furniture.bench',2,7],['furniture.bench',5,3],['furniture.parasol',3,5]]
];
export function lotSlot(x,y,expanded=false){
    if(x<0||y<0||x>=(expanded?11:9)||y>=(expanded?11:8)||x===7)return null;
    const allowed=lots.slice(0,expanded?16:9);
    let best=null, distance=2.05;
    allowed.forEach((lot,index)=>{
        const next=Math.hypot(lot.x-x,lot.y-y);
        if(next<distance){best=index;distance=next;}
    });
    return best;
}
export function groundPoint(row){
    return project(row.x+(row.footprint[0]-1)/2,row.y+(row.footprint[1]-1)/2);
}
export function groundPolygon(row){
    const {x,y,footprint:[w,h]}=row;
    return [[x-.5,y-.5],[x+w-.5,y-.5],[x+w-.5,y+h-.5],[x-.5,y+h-.5]].map(([a,b])=>project(a,b));
}
function terrainKey(scene,x,y){
    if(x===7&&scene!==1)return scene===2?(y===3?'wooden-bridge':'water'):'track-straight';
    if(x>=8&&scene===2)return y===3||y===4?'stone':'grass';
    if(scene===0){
        if(y===2||x===4||y===6&&x<5)return 'sidewalk';
        return x<3||x>=5&&y<4?'stone':'grass';
    }
    if(scene===1){
        if(y===2||x===2||x===6&&y>=3||y===6)return 'sidewalk';
        return x===4&&y>=4?'stone':'red-brick';
    }
    return y===3||x===2&&y>3||x===3&&y<3||y===6&&x<6?'stone':'grass';
}
const features={
    'ceramics-workshop':'buildings.pottery-workshop','book-house':'buildings.bookstore',
    railway:'buildings.station','park-garden':'nature.small-tree',ceramics:'buildings.pottery-workshop'
};
export function citySpriteBox(art,point){
    const h=art.width*art.dimensions[1]/art.dimensions[0];
    return {x:point.x-art.width*art.anchor[0],y:point.y-h*art.anchor[1],w:art.width,h};
}
export function cityDepthOrder(a,b){
    return depth(a)-depth(b)||a.x-b.x||a.y-b.y||a.id.localeCompare(b.id);
}
export function isometricCity(parent,{items,layout,selected,move,details,state,scene=0,building=false,expanded=false,role}){
    const panel=node('section',null,parent,'iso-prototype');
    const size=expanded?11:9;
    const depthSize=expanded?11:8;
    const canvas=node('canvas',null,panel);
    canvas.width=480;canvas.height=385;
    canvas.setAttribute('aria-label','等角小城市，亦可使用下方九格鍵盤操作');
    const screen=canvas.getContext('2d');
    // The town is drawn on its own layer so night can tint only the town, not the sky.
    const layer=document.createElement('canvas');layer.width=canvas.width;layer.height=canvas.height;
    const ctx=layer.getContext('2d');
    const images=new Map();
    function load(key){
        const art=cityArt[key];
        if(!images.has(key)){
            const img=new Image();
            images.set(key,{img});
            img.addEventListener('load',()=>{
                if(!key.startsWith('terrain.')){
                    const mask=document.createElement('canvas');
                    mask.width=img.naturalWidth;mask.height=img.naturalHeight;
                    const paint=mask.getContext('2d');
                    paint.drawImage(img,0,0);
                    images.get(key).pixels=paint.getImageData(0,0,mask.width,mask.height).data;
                }
                draw();
            },{once:true});
            img.src=key.startsWith('terrain.')?art.src.replace('.webp','-ground.webp'):art.src;
        }
        return images.get(key);
    }
    const rows=items.filter(item=>item.unlocked&&Number.isInteger(layout[item.id])).map(item=>{
        const asset=features[item.id];
        return {...item,...lots[layout[item.id]],asset,footprint:cityArt[asset].footprint??[1,1]};
    }).sort(cityDepthOrder);
    const props=layouts[scene].map(([asset,x,y],index)=>({id:'scene-'+index,asset,x,y,footprint:cityArt[asset].footprint??[1,1]}))
        .filter(prop=>canPlace(rows,prop.id,prop.x,prop.y,prop.footprint,size));
    const audit=new URLSearchParams(location.search).has('city-review');
    const candidates=Object.keys(cityArt).filter(key=>key.startsWith('buildings.'));
    const trial={id:'review',asset:candidates[0],x:2,y:2,footprint:cityArt[candidates[0]].footprint};
    let reviewing=false;
    const visibleRows=()=>reviewing?[trial,{id:'depth-reference',asset:'nature.small-tree',x:3,y:4,footprint:[1,1]}]:[...props,...rows];
    const anchorY=102;
    const initialZoom=expanded?.64:.78;
    state.zoom??=initialZoom;
    state.x??=0;
    state.y??=0;
    const status=node('p',building?'拖曳收藏物件，或選擇素材後點按場景。':null,panel,'node-note');
    status.setAttribute('role','status');
    if(!building)status.classList.add('visually-hidden');
    let gesture=null;
    let animation=0,started=0,elapsed=0;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const actors={};
    for(const mode of ['idle','walking']){
        const img=new Image();
        img.src='assets/characters/'+role+'/'+mode+'.png';
        img.addEventListener('load',draw,{once:true});actors[mode]=img;
    }
    function animate(time){
        if(!panel.isConnected||motion.matches||!state.playing){animation=0;return;}
        started||=time;
        elapsed=time-started;
        if(!document.hidden&&!gesture)draw();
        animation=requestAnimationFrame(animate);
    }
    state.light??=state.night?1:0;
    const stars=Array.from({length:46},(_,i)=>({x:(i*97.3)%480,y:(i*53.7)%210,r:.6+(i%4)*.35,t:i%7}));
    function sky(light){
        const W=canvas.width,H=canvas.height,mix=(a,b)=>'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*light)).join(',')+')';
        const gradient=screen.createLinearGradient(0,0,0,H);
        gradient.addColorStop(0,mix([166,214,255],[16,20,52]));
        gradient.addColorStop(.6,mix([222,240,255],[39,43,92]));
        gradient.addColorStop(1,mix([252,245,233],[58,52,104]));
        screen.fillStyle=gradient;screen.fillRect(0,0,W,H);
        if(light<1){
            // Sun and soft clouds by day.
            screen.globalAlpha=1-light;
            const sun=screen.createRadialGradient(412,52,0,412,52,46);
            sun.addColorStop(0,'rgba(255,236,150,1)');sun.addColorStop(.35,'rgba(255,214,102,.9)');sun.addColorStop(1,'rgba(255,214,102,0)');
            screen.fillStyle=sun;screen.beginPath();screen.arc(412,52,46,0,Math.PI*2);screen.fill();
            screen.fillStyle='rgba(255,255,255,.92)';
            for(const [x,y,k] of [[70,46,1],[170,28,.7],[300,64,.85]]){
                screen.beginPath();
                screen.ellipse(x,y,26*k,10*k,0,0,Math.PI*2);screen.ellipse(x+18*k,y-7*k,17*k,12*k,0,0,Math.PI*2);screen.ellipse(x-16*k,y-3*k,13*k,9*k,0,0,Math.PI*2);
                screen.fill();
            }
            screen.globalAlpha=1;
        }
        if(light>0){
            screen.globalAlpha=light;
            screen.fillStyle='#fff8dc';
            for(const star of stars){
                screen.globalAlpha=light*(.45+.55*((star.t+Math.floor(elapsed/600))%7)/7);
                screen.beginPath();screen.arc(star.x,star.y,star.r,0,Math.PI*2);screen.fill();
            }
            // Crescent moon.
            screen.globalAlpha=light;
            const glow=screen.createRadialGradient(64,58,0,64,58,60);
            glow.addColorStop(0,'rgba(255,244,200,.45)');glow.addColorStop(1,'rgba(255,244,200,0)');
            screen.fillStyle=glow;screen.beginPath();screen.arc(64,58,60,0,Math.PI*2);screen.fill();
            // Crescent: the disc minus an offset disc, clipped so nothing is cut out of the sky.
            screen.save();
            screen.beginPath();screen.arc(64,58,18,0,Math.PI*2);screen.clip();
            screen.beginPath();screen.rect(40,34,48,48);screen.arc(74,50,16,0,Math.PI*2);
            screen.fillStyle='#fff1b8';screen.fill('evenodd');
            screen.restore();
            screen.globalAlpha=1;
        }
    }
    function lights(things,light){
        if(light<=0)return;
        screen.save();
        screen.translate(240+state.x,anchorY+state.y);screen.scale(state.zoom,state.zoom);
        screen.globalCompositeOperation='lighter';
        const glow=(x,y,r,color,alpha)=>{
            const g=screen.createRadialGradient(x,y,0,x,y,r);
            g.addColorStop(0,color.replace('A',String(alpha*light)));g.addColorStop(1,color.replace('A','0'));
            screen.fillStyle=g;screen.beginPath();screen.arc(x,y,r,0,Math.PI*2);screen.fill();
        };
        for(const row of things){
            if(!row.asset)continue;
            const point=groundPoint(row),art=cityArt[row.asset];
            if(row.asset==='furniture.lamp'){
                const box=citySpriteBox(art,point);
                glow(point.x,box.y+box.h*.12,34,'rgba(255,214,120,A)',.85);
                glow(point.x,point.y,30,'rgba(255,190,90,A)',.35);
            }else if(row.asset.startsWith('buildings.')){
                const box=citySpriteBox(art,point);
                glow(point.x,box.y+box.h*.62,box.w*.5,'rgba(255,196,110,A)',.42);
            }else if(row.asset==='transportation.train'){
                glow(point.x-14,point.y-6,26,'rgba(255,246,200,A)',.6);
            }
        }
        screen.restore();
    }
    function draw(){
        const light=state.light;
        sky(light);
        ctx.clearRect(0,0,canvas.width,canvas.height);
        ctx.save();
        ctx.translate(240+state.x,anchorY+state.y);
        ctx.scale(state.zoom,state.zoom);
        function trace(points){
            ctx.beginPath();
            points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
            ctx.closePath();
        }
        const ground=groundPolygon({x:0,y:0,footprint:[size,depthSize]});
        // Draw extrusion only along the front-facing outer boundary.
        for(const [a,b] of [[ground[1],ground[2]],[ground[2],ground[3]]]){
            trace([a,b,{x:b.x,y:b.y+8},{x:a.x,y:a.y+8}]);
            ctx.fillStyle='#938354';ctx.fill();
        }
        trace(ground);
        ctx.fillStyle=scene===1?'#c18d70':'#9ab465';ctx.fill();
        ctx.save();ctx.clip();
        for(let y=0;y<depthSize;y++)for(let x=0;x<size;x++){
            const key='terrain.'+terrainKey(scene,x,y);
            const {img}=load(key);
            if(!img.complete||!img.naturalWidth)continue;
            const point=project(x,y);
            const poly=groundPolygon({x,y,footprint:[1,1]}).map(p=>({
                x:point.x+(p.x-point.x)*1.016,y:point.y+(p.y-point.y)*1.016
            }));
            ctx.save();
            ctx.transform((poly[1].x-poly[0].x)/128,(poly[1].y-poly[0].y)/128,
                (poly[3].x-poly[0].x)/128,(poly[3].y-poly[0].y)/128,poly[0].x,poly[0].y);
            ctx.drawImage(img,0,0,128,128);
            ctx.restore();
        }
        ctx.restore();
        if(state.debug){
            ctx.strokeStyle='#48665c';ctx.lineWidth=.7;
            for(let y=0;y<depthSize;y++)for(let x=0;x<size;x++){
                trace(groundPolygon({x,y,footprint:[1,1]}));ctx.stroke();
            }
        }
        const trail=gesture?.item&&gesture.moved&&gesture.cell?gesture.cell:null;
        const things=visibleRows();
        if(state.playing&&scene===0){
            const train=things.find(row=>row.asset==='transportation.train');
            if(train)things[things.indexOf(train)]={...train,y:6-5*(elapsed%5000)/5000};
        }
        if(!reviewing){
            const phase=state.playing&&!motion.matches?(elapsed%11000)/11000:0;
            const moving=phase>0&&phase<.8;
            const walk=moving?Math.sin(phase/.8*Math.PI)*2:0;
            things.push({id:'actor',x:2.7+walk,y:scene===2?3:2,footprint:[1,1],actor:moving?'walking':'idle'});
        }
        for(const row of things.sort(cityDepthOrder)){
            const point=groundPoint(row);
            ctx.fillStyle='rgba(52,39,25,.14)';
            ctx.beginPath();ctx.ellipse(point.x,point.y,9*(row.footprint[0]+row.footprint[1]),4,0,0,Math.PI*2);ctx.fill();
            if(row.actor){
                const actor=actors[row.actor];
                if(actor.complete&&actor.naturalWidth)ctx.drawImage(actor,point.x-13,point.y-26,26,26);
                continue;
            }
            const art=cityArt[row.asset],{img}=load(row.asset);
            const box=citySpriteBox(art,point);
            if(img.complete&&img.naturalWidth)ctx.drawImage(img,box.x,box.y,box.w,box.h);
        }
        if(state.debug){
            for(const row of things){
                const point=groundPoint(row);
                trace(groundPolygon(row));ctx.strokeStyle='#92134f';ctx.lineWidth=1.8;ctx.stroke();
                ctx.fillStyle='#92134f';ctx.beginPath();ctx.arc(point.x,point.y,3,0,Math.PI*2);ctx.fill();
                ctx.font='bold 9px system-ui';ctx.textAlign='center';
                ctx.fillText(row.title??row.asset?.split('.')[1]??row.id,point.x,point.y+11);
            }
        }
        if(trail&&building){
            const slot=lotSlot(trail.x,trail.y,expanded);
            if(slot!==null){
                const item=gesture.item;
                const target={...lots[slot],footprint:item.footprint};
                const valid=canPlace(rows,item.id,target.x,target.y,target.footprint,size);
                const art=cityArt[item.asset],{img}=load(item.asset);
                const box=citySpriteBox(art,groundPoint(target));
                if(img.complete&&img.naturalWidth){
                    ctx.save();ctx.globalAlpha=valid?.72:.38;
                    ctx.drawImage(img,box.x,box.y,box.w,box.h);ctx.restore();
                }
                trace(groundPolygon(target));ctx.strokeStyle=valid?'#375a25':'#aa3554';ctx.lineWidth=2;ctx.stroke();
            }
        }
        ctx.restore();
        if(light>0){
            // Moonlight: tint only the town's own pixels.
            ctx.save();ctx.globalCompositeOperation='source-atop';
            ctx.fillStyle='rgba(28,34,96,'+(.5*light)+')';ctx.fillRect(0,0,layer.width,layer.height);
            ctx.restore();
        }
        screen.drawImage(layer,0,0);
        lights(things,light);
    }
    let fade=0;
    function setNight(night){
        state.night=night;
        const from=state.light,to=night?1:0,begin=performance.now();
        cancelAnimationFrame(fade);
        if(motion.matches){state.light=to;draw();return;}
        const step=now=>{
            const k=Math.min(1,(now-begin)/700);
            state.light=from+(to-from)*(1-(1-k)**3);
            draw();
            if(k<1&&panel.isConnected)fade=requestAnimationFrame(step);
        };
        fade=requestAnimationFrame(step);
    }
    const position=event=>{
        const rect=canvas.getBoundingClientRect();
        const x=(event.clientX-rect.left)*480/rect.width;
        const y=(event.clientY-rect.top)*canvas.height/rect.height;
        const tile=unproject((x-240-state.x)/state.zoom,(y-anchorY-state.y)/state.zoom);
        return {x,y,tile:{x:Math.round(tile.x),y:Math.round(tile.y)}};
    };
    // Two fingers pinch to zoom; ctrl/⌘ + wheel (or a trackpad pinch) zooms on desktop; double tap zooms in.
    const touches=new Map();let pinch=null,lastTap=0;
    const clampZoom=z=>Math.min(2,Math.max(.5,z));
    function zoomAt(next,cx,cy){
        const z=clampZoom(next),k=z/state.zoom;
        state.x=cx-240-(cx-240-state.x)*k;state.y=cy-anchorY-(cy-anchorY-state.y)*k;state.zoom=z;
    }
    canvas.addEventListener('pointerdown',event=>{
        touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if(touches.size===2){
            const [a,b]=[...touches.values()];
            pinch={d:Math.hypot(a.x-b.x,a.y-b.y),zoom:state.zoom};gesture=null;return;
        }
    },{capture:true});
    const release=event=>{touches.delete(event.pointerId);if(touches.size<2)pinch=null;};
    canvas.addEventListener('pointerup',release,{capture:true});
    canvas.addEventListener('pointercancel',release,{capture:true});
    canvas.addEventListener('pointermove',event=>{
        if(!touches.has(event.pointerId))return;
        touches.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if(pinch&&touches.size===2){
            const [a,b]=[...touches.values()],rect=canvas.getBoundingClientRect();
            const cx=((a.x+b.x)/2-rect.left)*480/rect.width,cy=((a.y+b.y)/2-rect.top)*canvas.height/rect.height;
            zoomAt(pinch.zoom*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d,cx,cy);draw();
            event.stopImmediatePropagation();
        }
    },{capture:true});
    canvas.addEventListener('wheel',event=>{
        if(!event.ctrlKey&&!event.metaKey)return;
        event.preventDefault();
        const p=position(event);zoomAt(state.zoom*Math.exp(-event.deltaY/300),p.x,p.y);draw();
    },{passive:false});
    canvas.addEventListener('pointerdown',event=>{
        if(!event.isPrimary||event.button!==0||pinch)return;
        const now=performance.now();
        if(now-lastTap<300&&!building){const p=position(event);zoomAt(state.zoom+.3,p.x,p.y);draw();lastTap=0;return;}
        lastTap=now;
        canvas.setPointerCapture(event.pointerId);
        const p=position(event);
        const hit=visibleRows().sort(cityDepthOrder).reverse().find(row=>{
            const art=cityArt[row.asset];
            const box=citySpriteBox(art,groundPoint(row));
            const dx=(p.x-240-state.x)/state.zoom-box.x,dy=(p.y-anchorY-state.y)/state.zoom-box.y;
            if(dx<0||dy<0||dx>=box.w||dy>=box.h)return false;
            const {img,pixels}=load(row.asset);
            if(!pixels)return false;
            const ix=Math.floor(dx/box.w*img.naturalWidth),iy=Math.floor(dy/box.h*img.naturalHeight);
            return pixels[(iy*img.naturalWidth+ix)*4+3]>48;
        });
        const item=hit?.unlocked||hit===trial?hit:null;
        gesture={p,item,moved:false,x:state.x,y:state.y};
    });
    canvas.addEventListener('pointermove',event=>{
        if(!gesture||!event.isPrimary)return;
        const p=position(event);
        gesture.cell=p.tile;
        gesture.moved||=Math.hypot(p.x-gesture.p.x,p.y-gesture.p.y)>5;
        if(gesture.moved&&(!gesture.item||!building&&!reviewing)){
            state.x=gesture.x+p.x-gesture.p.x;
            state.y=gesture.y+p.y-gesture.p.y;
        }
        draw();
    });
    canvas.addEventListener('pointercancel',()=>{gesture=null;draw();});
    canvas.addEventListener('pointerup',event=>{
        if(!gesture||!event.isPrimary)return;
        const {item,moved}=gesture;
        gesture=null;
        const {x,y}=position(event).tile;
        if(item===trial){
            if(moved&&canPlace(visibleRows(),trial.id,x,y,trial.footprint,size)){
                Object.assign(trial,{x,y});status.textContent='試擺格位 '+x+'、'+y;
            }
            draw();return;
        }
        if(item&&!moved){details(item);return;}
        const id=building?(item?.id??(!moved?selected():null)):null;
        if(id){
            const slot=lotSlot(x,y,expanded);
            const target=slot===null?null:lots[slot];
            const footprint=cityArt[features[id]]?.footprint??[1,1];
            if(target&&canPlace(rows,id,target.x,target.y,footprint,size))move(id,slot);
            else status.textContent='位置超出網格或已有物件。';
        }
        draw();
    });
    const controls=node('div',null,panel,'iso-view-controls');
    if(audit){
        const label=node('label','建築試擺（不儲存）',panel);
        const picker=node('select',null,label);
        picker.setAttribute('aria-label','建築試擺');
        picker.add(new Option('目前場景',''));
        for(const key of candidates)picker.add(new Option(key.split('.')[1],key));
        picker.addEventListener('change',()=>{
            reviewing=Boolean(picker.value);
            status.textContent='拖曳物件到空格，或拖曳場景背景。';
            if(reviewing)Object.assign(trial,{asset:picker.value,x:2,y:2,footprint:cityArt[picker.value].footprint});
            draw();
        });
    }
    const zoomNote=()=>{status.textContent='縮放 '+Math.round(state.zoom*100)+'%';};
    const tool=(label,html,run,extra='')=>{
        const button=action(controls,'',()=>{run(button);draw();},'iso-float '+extra);
        button.innerHTML=html;button.setAttribute('aria-label',label);button.title=label;
        return button;
    };
    const dayNight=tool(state.night?'切換為白天':'切換為夜晚',icon(state.night?'sun':'moon'),button=>{
        setNight(!state.night);
        button.innerHTML=icon(state.night?'sun':'moon');
        button.setAttribute('aria-label',state.night?'切換為白天':'切換為夜晚');button.title=button.getAttribute('aria-label');
        status.textContent=state.night?'夜晚':'白天';
        button.setAttribute('aria-pressed',String(state.night));
    },'is-sky');
    dayNight.setAttribute('aria-pressed',String(Boolean(state.night)));
    tool('放大','<b>+</b>',()=>{zoomAt(state.zoom+.2,240,canvas.height/2);zoomNote();});
    tool('縮小','<b>−</b>',()=>{zoomAt(state.zoom-.2,240,canvas.height/2);zoomNote();});
    tool('回到中央',icon('locate'),()=>{Object.assign(state,{x:0,y:0,zoom:initialZoom});zoomNote();});
    // Developer tools stay out of the product unless the page is opened with ?debug=1.
    if(new URLSearchParams(location.search).has('debug')){
        action(panel,'Ground Anchor 與佔地格線',()=>{state.debug=!state.debug;draw();},'node-text');
        action(panel,'播放／暫停測試動態',()=>{
            state.playing=!state.playing;
            if(state.playing&&!motion.matches){started=0;animation=requestAnimationFrame(animate);}
            else if(animation){cancelAnimationFrame(animation);animation=0;}
        },'node-text');
    }
    state.playing??=!building;
    if(state.playing&&!motion.matches)animation=requestAnimationFrame(animate);
    draw();
}
