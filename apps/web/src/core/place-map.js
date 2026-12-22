import {readDevicePosition} from './device-position.js';
import {loadCorridorBoundary} from '../repository.js';
import {icon} from '../icons.js';
import {node,action,sheetRow,sheetHandle} from '../local/ui.js';

const size=256;
const origin={lat:24.996,lon:121.35};
export function project({lat,lon},zoom){
    const scale=size*2**zoom;
    const radians=Math.max(-85,Math.min(85,lat))*Math.PI/180;
    return {x:(lon+180)/360*scale,y:(1-Math.asinh(Math.tan(radians))/Math.PI)/2*scale};
}

export function placeMap(parent,{points,walks,boundary,onSelect,extraLayers=[],toolbar,initialPoint}){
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
    const reload=action(map,'重新載入地圖',()=>{
        tiles.replaceChildren();
        status.textContent='正在重新載入道路圖磚…';
        reload.hidden=true;
        paint();
    },'node-text');
    reload.hidden=true;
    const locationStatus=node('p',null,map,'node-note');locationStatus.setAttribute('role','status');
    const layers=node('div',null,map,'core-segments');
    const modes=new Set(['rail','bus','place','walk']);
    if(points.some(point=>point.kind==='bike'))modes.add('bike');
    const definitions=[['rail','鐵道'],['bus','站牌'],['place','地方'],['walk','步行'],['bike','YouBike']]
        .filter(([id])=>modes.has(id)).concat(extraLayers);
    const float=toolbar?node('div',null,map,'map-float-controls'):null;
    const layerSheet=toolbar?node('dialog',null,map,'corridor-sheet'):null;
    if(layerSheet){
        // The same sheet as everywhere else: handle, title at the left, 關閉 at the right, then the choices.
        layerSheet.classList.add('place-sheet','map-layer-sheet');
        sheetHandle(layerSheet);
        const head=node('div',null,layerSheet,'corridor-sheet-head place-sheet-head is-plain');
        node('h3','地圖圖層',head).id='map-layer-title';
        layerSheet.setAttribute('aria-labelledby','map-layer-title');
        action(head,'關閉',()=>layerSheet.close(),'node-text');
        layerSheet.append(layers);
        float.append(zoomIn,zoomOut);
        const toggle=action(float,'圖層',()=>layerSheet.showModal(),'map-float-button');
        toggle.innerHTML=icon('map');
        toggle.setAttribute('aria-label','地圖圖層');
        [zoomIn,zoomOut].forEach((button,index)=>{button.textContent=index?'−':'+';button.setAttribute('aria-label',index?'縮小':'放大');});
    }
    for(const [id,label] of definitions){
        const primary={rail:['火車沿線','train'],bus:['公車','bus'],bike:['YouBike','bike'],walk:['步行','walk']}[id];
        const control=action(toolbar&&primary?toolbar:layers,toolbar&&primary?primary[0]:label,()=>{
            if(modes.has(id))modes.delete(id);else modes.add(id);
            control.setAttribute('aria-pressed',String(modes.has(id)));
            drawMarks();
        },'node-text');
        if(toolbar&&primary)control.insertAdjacentHTML('afterbegin',icon(primary[1]));
        control.setAttribute('aria-pressed',String(modes.has(id)));
    }
    const locate=action(float??layers,'顯示我的位置',()=>{
        if(!window.nodeNative?.location&&!navigator.geolocation){locationStatus.textContent='裝置無法定位，可手動選擇站點。';return;}
        locate.disabled=true;
        locate.setAttribute('aria-busy','true');
        locationStatus.textContent='正在取得位置…';
        const finish=()=>{locate.disabled=false;locate.removeAttribute('aria-busy');};
        readDevicePosition(result=>{
            finish();
            if(!board.isConnected)return;
            if(result.coords.accuracy>500){locationStatus.textContent='定位不夠精確，請手動選站';return;}
            position={lat:result.coords.latitude,lon:result.coords.longitude};
            center=project(position,zoom);
            locationStatus.textContent='已移到我的位置。';paint();
        },error=>{finish();locationStatus.textContent=error.code===1?'沒有定位權限，請手動選站':'無法定位，可繼續手動選站。';},{timeout:8000,maximumAge:10000});
    },'node-text');
    let about=null;
    if(float){
        locate.classList.add('map-locate');locate.innerHTML=icon('locate');locate.setAttribute('aria-label','顯示我的位置');
        float.insertBefore(locate,float.lastElementChild);
        about=sheetRow(map,'地圖資料來源',{className:'map-attribution'});
    }
    const baseAttribution=node('a','底圖：內政部國土測繪中心',map,'node-text');
    baseAttribution.href='https://wmts.nlsc.gov.tw/wmts/1.0.0/WMTSCapabilities.xml';
    const fallbackLabel=node('a','離線區界參考（2010・CC0）',map,'node-text');
    fallbackLabel.href=boundary.source;
    const attribution=node('a','步行路網 © OpenStreetMap contributors',map,'node-text');
    attribution.href='https://www.openstreetmap.org/copyright';
    let zoom=initialPoint?12:10,center=project(initialPoint??origin,zoom),drag,position;
    let boundaries=[],selectedPoint=initialPoint?.id;
    const visible=point=>{
        const world=project(point,zoom);
        return [world.x-center.x+board.clientWidth/2,world.y-center.y+board.clientHeight/2];
    };
    function drawMarks(){
        marks.replaceChildren();routeLayer.replaceChildren();boundaryLayer.replaceChildren();
        boundaryLayer.setAttribute('viewBox','0 0 '+board.clientWidth+' '+board.clientHeight);
        for(const feature of boundaries){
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
        const clusters=new Map();
        const placeFilters=['indoor','favorite','visited'].filter(id=>modes.has(id));
        for(const point of items){
            const visibleLayer=point.kind==='place'&&placeFilters.length
                ? point.layers?.some(id=>placeFilters.includes(id))
                : modes.has(point.kind)||point.layers?.some(id=>modes.has(id));
            if(point.kind!=='self'&&!visibleLayer)continue;
            const [x,y]=visible(point);
            if(x<0||x>board.clientWidth||y<0||y>board.clientHeight)continue;
            if(['place','event','community'].includes(point.kind)){
                const cell=zoom<13?Math.floor(x/42)+':'+Math.floor(y/42):point.lat.toFixed(5)+':'+point.lon.toFixed(5);
                if(!clusters.has(cell))clusters.set(cell,[]);
                clusters.get(cell).push({point,x,y});
            }else marker(point,x,y);
        }
        for(const cluster of clusters.values()){
            const {point,x,y}=cluster[0];
            if(cluster.length===1){marker(point,x,y);continue;}
            const control=action(marks,String(cluster.length),()=>{
                if(zoom<13){
                    zoom=Math.min(14,zoom+2);
                    center=project(point,zoom);
                    paint();
                    return;
                }
                const dialog=node('dialog',null,map,'corridor-sheet');
                dialog.setAttribute('aria-label','同一位置的活動與地方');
                node('h3','同一位置的活動與地方',dialog);
                for(const item of cluster)action(dialog,item.point.name,()=>{dialog.close();onSelect(item.point);},'node-text');
                action(dialog,'關閉',()=>dialog.close(),'node-text');
                dialog.addEventListener('close',()=>{dialog.remove();control.focus();},{once:true});
                dialog.showModal();
            },'node-geo-marker node-geo-cluster');
            control.setAttribute('aria-label','顯示 '+cluster.length+' 個地方或活動');
            if(cluster.some(item=>item.point.layers?.includes('favorite')))control.dataset.saved='true';
            control.style.left=x+'px';control.style.top=y+'px';
        }
        function marker(point,x,y){
            const label=({rail:'站',bus:'公',bike:'車',place:'地',event:'活',community:'益',self:'你'})[point.kind]??'地';
            const control=action(marks,label,()=>{if(point.kind!=='self')onSelect(point);},'node-geo-marker');
            control.dataset.kind=point.kind;
            if(toolbar&&point.kind==='rail'&&selectedPoint===point.id){
                control.dataset.selected='true';
                node('span',point.name.replace(/車站$/,'')||point.name,control,'map-station-label');
            }
            if(point.layers?.includes('favorite'))control.dataset.saved='true';
            control.title=point.name;
            control.setAttribute('aria-label',point.name);
            control.style.left=x+'px';control.style.top=y+'px';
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
                    tile.crossOrigin='anonymous';tile.referrerPolicy='no-referrer';
                    tile.addEventListener('error',()=>{
                        if(!tile.isConnected)return;
                        status.textContent='部分地圖載不出來，站點資料仍可查看';
                        reload.hidden=false;
                    });
                    tile.addEventListener('load',()=>{if(status.textContent==='正在重新載入道路圖磚…')status.textContent='';});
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
    loadCorridorBoundary().then(features=>{
        if(!map.isConnected)return;
        boundaries=features;
        if(board.clientWidth)drawMarks();
    }).catch(()=>{
        fallbackLabel.textContent='2010 區界暫時無法載入';
    });
    if(float){
        about.append(baseAttribution,fallbackLabel,attribution,bar);
        status.classList.add('map-status');locationStatus.classList.add('map-location-status');
        // Keep messages and the retry button stacked in one box so nothing overlaps the attribution.
        const box=node('div',null,null,'map-status-box');
        status.before(box);
        box.append(locationStatus,status,reload);
        reload.classList.add('map-reload');
    }
    return {setPoints(next){points=next;if(board.clientWidth)drawMarks();},
        focus(point){selectedPoint=point.id;center=project(point,zoom);if(board.clientWidth)paint();}};
}
