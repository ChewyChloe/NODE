import {cityScenes,isometricCity} from './isometric-city.js';
import {cityEvidence,placeCityObject,verifiedVisits} from './growth.js';
import {loadPlaceData} from './local-places.js';
import {drawCompanion} from '../local/personal.js';
import {stations,newId,localDay,roleNames} from '../local/domain.js';
import {node,action,card,capsuleField} from '../local/ui.js';

export const museumSource='https://www.ceramics.ntpc.gov.tw/xmdoc/cont?xsmsid=0L196418676818644838&sid=0L196422589861814951';
export const heritage={
    ceramics:{id:'ceramics',station:'yingge',place:'ceramics',building:'新北市立鶯歌陶瓷博物館',
        topic:'陶瓷工藝',story:'從鶯歌車站出發，可以到新北市立鶯歌陶瓷博物館認識地方陶瓷。館方提供展覽與參觀資訊，出發前可以先查看最新公告。',
        source:museumSource,rights:'館方公開網頁。本站僅自撰摘要與連結，插圖非史料。'}
};
function sourceLink(parent,entry){
    const source=node('details',null,parent,'node-story-source');
    node('summary','資料來源',source);
    node('p',entry.building+'官方網站。'+entry.rights,source,'node-note');
    const link=node('a','開啟館方官網（新分頁）',source,'node-text');
    link.href=entry.source;link.target='_blank';link.rel='noopener noreferrer';
}
export function heritageCard(parent,entry,ctx){
    const story=card(parent,entry.building,entry.story,'pink');
    sourceLink(story,entry);
    const saved=ctx.data.favorites.some(row=>row.place===entry.place);
    action(story,saved?'已加入收藏':'收藏故事與地點',()=>{
        if(saved){ctx.go('local-favorites');return;}
        ctx.change(d=>d.favorites.push({id:newId(),place:entry.place,status:'wish'}),'已加入探索收藏');
    },'node-text');
    return story;
}
const objects=[
    ['ceramics','鶯歌陶器','在鶯歌車站完成定位打卡','assets/station-pottery.png'],
    ['ceramics-workshop','陶藝工坊','在鶯歌陶瓷博物館附近完成景點打卡','assets/scenes/assets/culture/pottery_workshop_v1.png'],
    ['park-garden','小花園','在已查核的公園附近完成景點打卡','assets/scenes/assets/nature/urban_park_v2.png'],
    ['book-house','小書屋','在已查核的書店或圖書館附近完成景點打卡',null],
    ['railway','沿線鐵道','在兩座不同的沿線鐵道站點完成定位打卡','assets/corridor-railway.png']
];
export function cityObjects(data,catalog){
    const evidence=cityEvidence(data,catalog);
    return objects.map(([id,title,condition,art])=>({id,title,condition,art,unlocked:!!evidence[id],proof:evidence[id]}));
}
export function miniCity(parent,ctx){
    const content=node('div',null,parent,'growth-city');
    const loading=node('p','正在讀取地方圖鑑…',content,'node-note');
    function render(catalog={}){
        if(!loading.isConnected)return;
        content.replaceChildren();
        const items=cityObjects(ctx.data,catalog);
        const available=items.filter(item=>item.unlocked);
        const scenes=cityScenes.map((title,i)=>[title,[
            'assets/corridor-railway.png','assets/scenes/assets/culture/pottery_workshop_v1.png',
            'assets/scenes/assets/nature/urban_park_v2.png'
        ][i]]);
        const select=capsuleField(content,'小城場景',scenes.map(([name],index)=>[String(index),name]),ctx.ui.cityScene??'0');
        const controls=node('div',null,content,'city-mode');
        const building=ctx.ui.cityBuild??false;
        for(const [value,title] of [[false,'欣賞'],[true,'建造']]){
            const button=action(controls,title,()=>{ctx.ui.cityBuild=value;ctx.redraw();},'node-text');
            button.setAttribute('aria-pressed',String(building===value));
        }
        const expand=ctx.data.profile.cityExpanded??[];
        const protoBody=node('div',null,content,'city-stage');
        const status=node('p',null,content,'node-note');status.setAttribute('aria-live','polite');
        const keyboard=node('details',null,content,'city-keyboard');
        node('summary','以格位編輯',keyboard);
        keyboard.open=ctx.ui.cityKeyboard??false;
        keyboard.addEventListener('toggle',()=>{if(keyboard.isConnected)ctx.ui.cityKeyboard=keyboard.open;});
        const cells=node('div',null,keyboard,'growth-cells');
        cells.setAttribute('aria-label','城市配置');
        if(!building)keyboard.hidden=true;
        const drawer=node('dialog',null,content,'corridor-sheet city-library-sheet');
        drawer.setAttribute('aria-label','城市素材庫');
        const drawerHeader=node('div',null,drawer,'corridor-sheet-head');
        node('h3','城市素材庫',drawerHeader);
        action(drawerHeader,'關閉',()=>drawer.close(),'node-text');
        const openLibrary=action(controls,'素材庫',()=>drawer.showModal());
        drawer.addEventListener('close',()=>openLibrary.focus({preventScroll:true}));
        const list=node('div',null,drawer,'growth-objects');
        const archive=node('details',null,drawer);
        node('summary','瀏覽全部 81 件素材',archive);
        const catalogSlot=node('div',null,archive);
        archive.addEventListener('toggle',async()=>{
            if(!archive.open||catalogSlot.childElementCount)return;
            const pending=node('p','讀取素材…',catalogSlot,'node-note');
            try{
                const response=await fetch('assets/city/library.json');
                if(!response.ok)throw new Error('unavailable');
                const rows=await response.json();
                pending.remove();
                for(const [kind,label] of [['Buildings','建築'],['Terrain','地形'],['Transportation','交通'],['Nature','自然'],['Furniture','街道物件']]){
                    const shelf=node('details',null,catalogSlot);
                    const category=rows.filter(row=>row.category===kind);
                    node('summary',label+' '+category.length,shelf);
                    shelf.addEventListener('toggle',()=>{
                        if(!shelf.open||shelf.childElementCount>1)return;
                        const grid=node('div',null,shelf,'city-catalog-grid');
                        for(const row of category){
                            const tile=node('figure',null,grid);
                            const img=node('img',null,tile);img.src=row.src;img.alt='';img.loading='lazy';
                            node('figcaption',row.name,tile);
                        }
                    });
                }
            }catch{pending.textContent='目前無法讀取素材，可稍後再試。';}
        });
        const history=ctx.ui.isoHistory??={undo:[],redo:[]};
        let updating=false;
        async function apply(id,slot,historyDirection){
            if(updating)return;
            const scene=select.value;
            const from=ctx.current().profile.cityLayout?.[scene]?.[id]??null;
            if(from===slot)return;
            updating=true;
            const saved=await ctx.change(data=>placeCityObject(data,catalog,id,slot,scene),'小城市配置已儲存');
            updating=false;
            if(!saved)return;
            if(historyDirection){
                const other=historyDirection==='undo'?'redo':'undo';
                history[other].push(history[historyDirection].pop());
            }else{
                history.undo.push({id,scene,from,to:slot});
                history.redo=[];
            }
            ctx.redraw();
        }
        function draw(){
            const scene=select.value;
            protoBody.replaceChildren();
            const expanded=expand.includes(scene);
            isometricCity(protoBody,{items,layout:ctx.data.profile.cityLayout?.[scene]??{},selected:()=>ctx.ui.cityObject,
                move:apply,details,scene:Number(scene),building,expanded,role:ctx.data.profile.role,state:ctx.ui.isoView??={}});
            if(building&&!expanded)action(protoBody,'擴建街區',()=>ctx.change(data=>{
                data.profile.cityExpanded=[...new Set([...(data.profile.cityExpanded??[]),scene])];
                ctx.ui.isoView=null;
            },'已擴建街區'),'node-text');
            if(building)for(const [direction,label] of [['undo','復原'],['redo','重做']]){
                const record=history[direction].at(-1);
                const current=record?ctx.data.profile.cityLayout?.[scene]?.[record.id]??null:null;
                const expected=direction==='undo'?record?.to:record?.from;
                const button=action(protoBody,label,()=>apply(record.id,direction==='undo'?record.from:record.to,direction),'node-text');
                button.disabled=!record||record.scene!==scene||current!==expected;
            }
            cells.replaceChildren();
            const layout=ctx.data.profile.cityLayout?.[scene]??{};
            for(let slot=0;slot<(expanded?16:9);slot++){
                const item=available.find(object=>layout[object.id]===slot);
                const button=action(cells,item?item.title:'＋',()=>{
                    const selected=ctx.ui.cityObject;
                    if(item){details(item);return;}
                    if(!selected){status.textContent='請先選一件已解鎖的物件。';return;}
                    apply(selected,slot);
                },item?'growth-cell filled':'growth-cell');
                if(item?.art){
                    const icon=node('img',null,button);
                    icon.src=item.art;icon.alt='';
                    button.prepend(icon);
                }
                button.setAttribute('aria-label',item?item.title:'空位 '+(slot+1));
            }
        }
        select.addEventListener('change',()=>{ctx.ui.cityScene=select.value;ctx.ui.isoView=null;draw();});
        draw();
        node('p','探索收藏 '+available.length+'／'+items.length,drawerHeader,'node-note');
        function details(item){
            const dialog=node('dialog',null,content,'corridor-sheet');
            const heading=node('h3',item.title,dialog);
            heading.id='city-object-title';
            dialog.setAttribute('aria-labelledby',heading.id);
            node('p',item.condition,dialog);
            const proof=item.proof;
            if(proof){
                const place=catalog.places?.find(row=>row.id===proof.place);
                const station=stations.find(row=>row.id===proof.station);
                const journey=ctx.data.journeys.find(row=>row.visitIds.includes(proof.id));
                const entries=ctx.data.entries.filter(row=>journey?row.journeyId===journey.id:
                    row.station===proof.station&&row.date===proof.date&&row.place===proof.place);
                node('p','首次取得 '+proof.date+' · '+(place?.name??station?.name??'')+' · 裝置定位',dialog);
                if(place?.summary)node('p',place.summary,dialog);
                if(journey)action(dialog,'查看來源旅程',()=>{ctx.ui.journeyId=journey.id;ctx.go('core-journeys');});
                for(const entry of entries){
                    node('p',entry.text,dialog);
                    if(entry.photo){const image=node('img',null,dialog,'node-journal-photo');image.src=entry.photo;image.alt='旅程照片';image.loading='lazy';}
                }
                action(dialog,'查看護照',()=>{ctx.ui.stamp=proof.station;ctx.go('local-passport');},'node-text');
                action(dialog,'再訪這個地方',()=>{ctx.ui.placeStation=proof.station;ctx.go('core-local-places');});
                if(building&&ctx.data.profile.cityLayout?.[select.value]?.[item.id]!==undefined)
                    action(dialog,'收回物件',()=>{dialog.close();apply(item.id,null);},'node-text');
            }
            action(dialog,'關閉',()=>dialog.close(),'node-text');
            dialog.addEventListener('close',()=>dialog.remove(),{once:true});
            dialog.showModal();
        }
        for(const item of items){
            const tile=node('article',null,list);
            if(item.art&&item.unlocked){
                const image=node('img',null,tile);image.src=item.art;image.alt='';image.loading='lazy';
            }
            node('strong',item.title,tile);
            node('p',item.unlocked?'已取得':'未解鎖',tile,'node-note');
            action(tile,'物件詳情',()=>details(item),'node-text');
            if(item.unlocked){
                const choose=action(tile,'選擇放置',()=>{
                    ctx.ui.cityObject=item.id;
                    for(const button of list.querySelectorAll('[aria-pressed]'))button.setAttribute('aria-pressed',String(button===choose));
                    status.textContent='已選擇 '+item.title+'，請選一個空位。';
                    drawer.close();
                    if(!building){ctx.ui.cityBuild=true;ctx.redraw();}
                });
                choose.setAttribute('aria-pressed',String(ctx.ui.cityObject===item.id));
            }
        }
        const companion=card(content,roleNames[ctx.data.profile.role]+'的旅行回憶',null,'cream');
        drawCompanion(companion,ctx.data,ctx.mood,()=>ctx.react('tap'));
        const role=ctx.data.profile.role;
        const unlocked=verifiedVisits(ctx.data).some(row=>row.role===role&&row.station==='yingge'&&row.place==='ceramics');
        if(unlocked){
            const equipped=ctx.data.profile.companionPins?.includes(role);
            action(companion,equipped?'取下陶藝旅行徽章':'佩戴陶藝旅行徽章',()=>ctx.change(data=>{
                const pins=data.profile.companionPins??[];
                data.profile.companionPins=equipped?pins.filter(id=>id!==role):[...pins,role];
            },'旅伴配件已更新'),'node-text');
        }else node('p','和這位旅伴在陶博館完成景點打卡，即可取得陶藝旅行徽章',companion,'node-note');
        const met=ctx.data.profile.companionMet?.[role];
        if(met){
            const visits=verifiedVisits(ctx.data).filter(row=>row.role===role&&row.date>=met);
            const ids=new Set(visits.map(row=>row.id));
            node('p','相遇於 '+met,companion);
            node('p','共同旅程 '+ctx.data.journeys.filter(row=>row.visitIds.some(id=>ids.has(id))).length+' 趟 · '+new Set(visits.map(row=>row.place||row.station)).size+' 個探索地點',companion);
            for(const row of visits.slice(-3).reverse())
                node('p',row.date+' · '+(catalog.places?.find(place=>place.id===row.place)?.name??stations.find(station=>station.id===row.station)?.name),companion,'node-note');
        }else action(companion,'記下今天相遇',()=>ctx.change(data=>{data.profile.companionMet={...data.profile.companionMet,[role]:localDay()};},'已記下相遇日'));
        action(content,'前往打卡',()=>ctx.go('local-checkin'));
        if(available.length)action(content,'分享我的小城市',()=>{ctx.ui.shareTheme='city';ctx.go('local-share');});
    }
    loadPlaceData().then(render).catch(()=>render());
}
