import {node,action} from '../local/ui.js';

const size=256;
const origin={lat:24.996,lon:121.35};
export function project({lat,lon},zoom){
    const scale=size*2**zoom;
    const radians=Math.max(-85,Math.min(85,lat))*Math.PI/180;
    return {x:(lon+180)/360*scale,y:(1-Math.asinh(Math.tan(radians))/Math.PI)/2*scale};
}

export function placeMap(parent,{points,walks,boundary,onSelect}){
    const map=node('section',null,parent,'node-real-map');
    const bar=node('div',null,map,'core-segments');
    const zoomOut=action(bar,'縮小',()=>changeZoom(-1),'node-text');
    const zoomIn=action(bar,'放大',()=>changeZoom(1),'node-text');
    action(bar,'回到路廊',()=>{zoom=10;center=project(origin,zoom);paint();},'node-text');
    const board=node('div',null,map,'node-map-viewport');
    board.tabIndex=0;
    board.setAttribute('aria-label','地理地圖。方向鍵移動，可用上方按鈕縮放');
    const surface=node('div',null,board,'node-map-surface');
    const boundaryLayer=document.createElementNS('http://www.w3.org/2000/svg','svg');
    boundaryLayer.classList.add('node-map-boundary');
    boundaryLayer.setAttribute('aria-hidden','true');
    surface.append(boundaryLayer);
    const tiles=node('div',null,surface);
    const marks=node('div',null,surface);
    const routeLayer=document.createElementNS('http://www.w3.org/2000/svg','svg');
    routeLayer.classList.add('node-map-route');
    routeLayer.setAttribute('aria-hidden','true');
    surface.insertBefore(routeLayer,marks);
    const status=node('p',null,map,'node-note');status.setAttribute('role','status');
    const locationStatus=node('p',null,map,'node-note');locationStatus.setAttribute('role','status');
    const layers=node('div',null,map,'core-segments');
    const modes=new Set(['rail','bus','place','walk']);
    if(points.some(point=>point.kind==='bike'))modes.add('bike');
    for(const [id,label] of [['rail','鐵道'],['bus','站牌'],['place','地方'],['walk','步行'],['bike','YouBike']]){
        if(!modes.has(id))continue;
        const control=action(layers,label,()=>{
            if(modes.has(id))modes.delete(id);else modes.add(id);
            control.setAttribute('aria-pressed',String(modes.has(id)));
            drawMarks();
        },'node-text');
        control.setAttribute('aria-pressed','true');
    }
    action(layers,'顯示我的位置',()=>{
        if(!navigator.geolocation){locationStatus.textContent='裝置無法定位，可手動選擇站點。';return;}
        navigator.geolocation.getCurrentPosition(result=>{
            if(!board.isConnected)return;
            if(result.coords.accuracy>500){locationStatus.textContent='定位精確度不足，請手動選擇站點。';return;}
            position={lat:result.coords.latitude,lon:result.coords.longitude};
            locationStatus.textContent='已定位。若記號未顯示，代表你在目前的地圖範圍外。';drawMarks();
        },()=>{locationStatus.textContent='無法定位，可繼續手動選站。';},{timeout:8000,maximumAge:10000});
    },'node-text');
    node('p','定位只在裝置上繪出記號，不會移動圖磚請求範圍。',map,'node-note');
    const baseAttribution=node('a','底圖：內政部國土測繪中心',map,'node-text');
    baseAttribution.href='https://wmts.nlsc.gov.tw/wmts/1.0.0/WMTSCapabilities.xml';
    const fallbackLabel=node('a','離線區界參考（2010・CC0）',map,'node-text');
    fallbackLabel.href=boundary.source;
    const attribution=node('a','步行路網 © OpenStreetMap contributors',map,'node-text');
    attribution.href='https://www.openstreetmap.org/copyright';
    let zoom=10,center=project(origin,zoom),drag,position;
    const visible=point=>{
        const world=project(point,zoom);
        return [world.x-center.x+board.clientWidth/2,world.y-center.y+board.clientHeight/2];
    };
    function drawMarks(){
        marks.replaceChildren();routeLayer.replaceChildren();boundaryLayer.replaceChildren();
        boundaryLayer.setAttribute('viewBox','0 0 '+board.clientWidth+' '+board.clientHeight);
        for(const feature of boundary.features){
            const geometry=feature.geometry;
            const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
            for(const polygon of polygons)for(const ring of polygon){
                const area=document.createElementNS('http://www.w3.org/2000/svg','polygon');
                area.setAttribute('points',ring.map(([lon,lat])=>visible({lat,lon}).join(',')).join(' '));
                boundaryLayer.append(area);
            }
        }
        routeLayer.setAttribute('viewBox','0 0 '+board.clientWidth+' '+board.clientHeight);
        for(const walk of modes.has('walk')?walks:[]){
            const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
            line.setAttribute('points',walk.geometry.coordinates.map(([lon,lat])=>visible({lat,lon}).join(',')).join(' '));
            routeLayer.append(line);
        }
        const items=position?[...points,{...position,kind:'self',name:'我的位置'}]:points;
        for(const point of items){
            if(point.kind!=='self'&&!modes.has(point.kind))continue;
            const [x,y]=visible(point);
            if(x<0||x>board.clientWidth||y<0||y>board.clientHeight)continue;
            const marker=action(marks,point.kind==='self'?'你':({'rail':'站','bus':'公','bike':'車','place':'地'}[point.kind]??'地'),()=>{
                if(point.kind!=='self')onSelect(point);
            },'node-geo-marker');
            marker.dataset.kind=point.kind;
            marker.title=point.name;marker.setAttribute('aria-label',point.name);marker.style.left=x+'px';marker.style.top=y+'px';
        }
    }
    function paint(){
        const width=board.clientWidth,height=board.clientHeight;
        if(!width||!height)return;
        zoomOut.disabled=zoom<=9;zoomIn.disabled=zoom>=14;
        const x0=center.x-width/2,y0=center.y-height/2;
        const wanted=new Set();
        for(let y=Math.floor(y0/size);y<=Math.floor((y0+height-1)/size);y++){
            if(y<0||y>=2**zoom)continue;
            for(let x=Math.floor(x0/size);x<=Math.floor((x0+width-1)/size);x++){
                const key=zoom+'/'+((x%2**zoom+2**zoom)%2**zoom)+'/'+y;
                wanted.add(key);
                const tile=tiles.querySelector('[data-tile="'+key+'"]')??node('img',null,tiles,'node-geo-tile');
                if(!tile.dataset.tile){
                    tile.alt='';tile.dataset.tile=key;tile.draggable=false;
                    tile.addEventListener('error',()=>{status.textContent='部分道路圖磚無法載入，已保留 2010 區界底圖、站點及步行資料。';});
                    tile.src='https://wmts.nlsc.gov.tw/wmts/EMAP6_OPENDATA/default/GoogleMapsCompatible/'+zoom+'/'+y+'/'+((x%2**zoom+2**zoom)%2**zoom);
                }
                tile.style.left=x*size-x0+'px';tile.style.top=y*size-y0+'px';
            }
        }
        Array.from(tiles.children).filter(tile=>!wanted.has(tile.dataset.tile)).forEach(tile=>tile.remove());
        drawMarks();
    }
    function changeZoom(change){
        const next=Math.max(9,Math.min(14,zoom+change));const scale=2**(next-zoom);
        center={x:center.x*scale,y:center.y*scale};zoom=next;paint();
    }
    function move(dx,dy){
        center={x:Math.min(2**zoom*size,Math.max(0,center.x+dx)),y:Math.min(2**zoom*size,Math.max(0,center.y+dy))};paint();
    }
    board.addEventListener('keydown',event=>{
        const key={ArrowLeft:[-60,0],ArrowRight:[60,0],ArrowUp:[0,-60],ArrowDown:[0,60]}[event.key];
        if(key){event.preventDefault();move(...key);}
    });
    board.addEventListener('pointerdown',event=>{
        if(event.target.closest('button'))return;
        drag={id:event.pointerId,x:event.clientX,y:event.clientY};board.setPointerCapture(event.pointerId);
    });
    board.addEventListener('pointermove',event=>{
        if(drag?.id===event.pointerId)surface.style.transform='translate('+(event.clientX-drag.x)+'px,'+(event.clientY-drag.y)+'px)';
    });
    board.addEventListener('pointerup',event=>{
        if(drag?.id!==event.pointerId)return;
        const offset=[drag.x-event.clientX,drag.y-event.clientY];drag=null;surface.style.transform='';move(...offset);
    });
    board.addEventListener('pointercancel',()=>{drag=null;surface.style.transform='';});
    const resize=new ResizeObserver(()=>{
        if(!map.isConnected){resize.disconnect();return;}
        paint();
    });
    resize.observe(board);
}
