import {node,action} from '../local/ui.js';
import {glyph} from './place-ui.js';

// Illustrated corridor map: a schematic of the rail stations, not a geographic map.
// Only stations and places that exist in the verified catalog are drawn; nothing is inferred.
const STEP=82,PAD=64,H=300;
const PIN=[[-78,-66],[4,-96],[86,-70],[44,86]];
// Every pin opens a place, so every pin is black; the picture says what kind. Grey is kept for things that cannot be used.
const TONES=[
    [/博物館|文化資產|古蹟|鐵道文化/,'city'],
    [/工藝|陶/,'vase'],
    [/美術館|展覽/,'star'],
    [/咖啡|甜品|餐飲|市集|商家/,'food'],
    [/公園|步道|校園|公共空間/,'walk'],
    [/圖書館|書店/,'book']
];
export function placeTone(type=''){
    const hit=TONES.find(([pattern])=>pattern.test(type));
    return {icon:hit?hit[1]:'pin',color:'#111111'};
}
const ns='http://www.w3.org/2000/svg';
function draw(svg,tag,attrs){
    const el=document.createElementNS(ns,tag);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    svg.append(el);return el;
}

export function corridorIllustration(host,{rail,places,onStation,onPlace}){
    const card=node('section',null,host,'cmap');
    const scroll=node('div',null,card,'cmap-scroll');
    scroll.tabIndex=0;
    scroll.setAttribute('aria-label','沿線插畫地圖，可左右捲動');
    const W=PAD*2+STEP*(rail.length-1);
    const canvas=node('div',null,scroll,'cmap-canvas');
    canvas.style.width=W+'px';canvas.style.height=H+'px';
    const svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('aria-hidden','true');
    svg.classList.add('cmap-bg');
    canvas.append(svg);
    const points=rail.map((station,index)=>({station,x:PAD+index*STEP,y:150+Math.round(16*Math.sin(index*1.15))}));
    // Blocks of houses, roads and the river are decoration only.
    for(let x=40;x<W;x+=150){
        const lean=(x/150)%2?18:-14;
        draw(svg,'path',{d:'M'+x+' -10 Q'+(x+lean)+' 150 '+(x-lean)+' 310',class:'cmap-road'});
    }
    draw(svg,'path',{d:'M-10 62 C'+W*.25+' 40 '+W*.5+' 92 '+(W+10)+' 58',class:'cmap-road'});
    draw(svg,'path',{d:'M-10 236 C'+W*.3+' 214 '+W*.6+' 262 '+(W+10)+' 226',class:'cmap-road is-thin'});
    for(let x=90;x<W;x+=210){
        const top=(x/210)%2?28:214;
        draw(svg,'rect',{x,y:top,width:22,height:30,rx:3,class:'cmap-house'});
        draw(svg,'rect',{x:x+26,y:top+10,width:18,height:20,rx:3,class:'cmap-house'});
    }
    draw(svg,'path',{d:'M-20 300 C'+W*.2+' 250 '+W*.38+' 300 '+W*.55+' 262 S'+W*.85+' 196 '+(W+20)+' 214',class:'cmap-river'});
    draw(svg,'path',{d:'M-20 300 C'+W*.2+' 250 '+W*.38+' 300 '+W*.55+' 262 S'+W*.85+' 196 '+(W+20)+' 214',class:'cmap-river-line'});
    draw(svg,'circle',{cx:-6,cy:20,r:44,class:'cmap-green'});
    draw(svg,'circle',{cx:W+4,cy:H-10,r:52,class:'cmap-green'});
    draw(svg,'circle',{cx:W*.5,cy:H+16,r:34,class:'cmap-green'});
    let d='M'+points[0].x+' '+points[0].y;
    for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],mid=(a.x+b.x)/2;
        d+=' C'+mid+' '+a.y+' '+mid+' '+b.y+' '+b.x+' '+b.y;
    }
    draw(svg,'path',{d,class:'cmap-rail'});
    const pins=node('div',null,canvas,'cmap-pins');
    const stops=points.map(({station,x,y})=>{
        const name=station.name.replace(/車站$/,'');
        const stop=action(canvas,'',()=>onStation(station.id),'cmap-stop');
        stop.style.left=x+'px';stop.style.top=y+'px';
        stop.innerHTML='<i></i><span></span>';
        stop.querySelector('span').textContent=name;
        stop.setAttribute('aria-label',name);
        return {id:station.id,x,y,stop};
    });
    const me=node('span',null,canvas,'cmap-me');
    me.innerHTML='<svg viewBox="0 0 61 72" aria-hidden="true"><path fill="#ffe500" d="M30 2C10 2 3 14 3 28q0 14 24 40 4 4 8 0 23-25 23-40C58 12 47 2 30 2Z"/><ellipse fill="#fff" cx="30" cy="27" rx="15" ry="14"/><circle cx="24" cy="27" r="3.6" fill="#111111"/><circle cx="36" cy="27" r="3.6" fill="#111111"/></svg>';
    const buddy=node('img',null,card,'cmap-buddy');buddy.src='assets/characters/yellow_cloud/happy.png';buddy.alt='';
    function select(id){
        const current=stops.find(row=>row.id===id)??stops[0];
        for(const row of stops){
            row.stop.classList.toggle('is-on',row===current);
            row.stop.setAttribute('aria-pressed',String(row===current));
        }
        me.style.left=current.x+'px';me.style.top=current.y+'px';
        pins.replaceChildren();
        places.filter(place=>place.station===current.id).slice(0,PIN.length).forEach((place,index)=>{
            const [dx,dy]=PIN[index],tone=placeTone(place.type);
            const pin=action(pins,'',()=>onPlace(place),'cmap-pin'+(dy>0?' is-below':''));
            pin.style.left=Math.max(30,Math.min(W-30,current.x+dx))+'px';pin.style.top=(current.y+dy)+'px';
            pin.style.setProperty('--tone',tone.color);
            pin.innerHTML=glyph(tone.icon);
            pin.setAttribute('aria-label',place.name+'・'+place.type);
            pin.title=place.name;
        });
        const zoom=Number(getComputedStyle(canvas).zoom)||1; // shorter phones draw the map smaller
        const target=current.x*zoom-scroll.clientWidth/2;
        scroll.scrollTo?.({left:Math.max(0,target),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
    return {element:card,select};
}
