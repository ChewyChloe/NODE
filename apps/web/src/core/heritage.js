import {cityScenes,isometricCity} from './isometric-city.js';
import {cityEvidence,placeCityObject,verifiedVisits} from './growth.js';
import {loadPlaceData} from './local-places.js';
import {drawCompanion} from '../local/personal.js';
import {stations,newId,localDay,roleNames} from '../local/domain.js';
import {node,action,card,sheetRow} from '../local/ui.js';
import {glyph} from './place-ui.js';

export const museumSource='https://www.ceramics.ntpc.gov.tw/xmdoc/cont?xsmsid=0L196418676818644838&sid=0L196422589861814951';
export const heritage={
    ceramics:{id:'ceramics',station:'yingge',place:'ceramics',building:'新北市立鶯歌陶瓷博物館',
        topic:'陶瓷工藝',story:'從鶯歌車站出發，可以到新北市立鶯歌陶瓷博物館認識地方陶瓷。館方提供展覽與參觀資訊，出發前可以先查看最新公告。',
        source:museumSource,rights:'館方公開網頁。本站僅自撰摘要與連結，插圖非史料。'}
};
function sourceLink(parent,entry){
    const source=sheetRow(parent,'資料來源',{className:'node-story-source',subtitle:entry.building,key:'source-'+entry.building});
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
        const building=ctx.ui.cityBuild??false;
        // Mockup 4-9: centred 編輯/檢視 switch above the canvas.
        const controls=node('div',null,content,'city-mode');
        controls.setAttribute('role','group');controls.setAttribute('aria-label','小城市模式');
        for(const [value,title] of [[true,'編輯'],[false,'檢視']]){
            const button=action(controls,title,()=>{ctx.ui.cityBuild=value;ctx.redraw();},'city-mode-option');
            button.setAttribute('aria-pressed',String(building===value));
        }
        const expand=ctx.data.profile.cityExpanded??[];
        const protoBody=node('div',null,content,'city-stage');
        // Scene thumbnails replace the old pill field; `select.value` keeps the scene index.
        const select={value:ctx.ui.cityScene??'0'};
        const carousel=node('div',null,content,'city-scenes');
        carousel.setAttribute('role','group');carousel.setAttribute('aria-label','小城場景');
        const sceneButtons=[];
        const pick=index=>{
            select.value=String((index+scenes.length)%scenes.length);
            ctx.ui.cityScene=select.value;ctx.ui.isoView=null;
            sceneButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(String(i)===select.value)));
            draw();
        };
        const prev=action(carousel,'',()=>pick(Number(select.value)-1),'city-scene-arrow');
        prev.setAttribute('aria-label','上一個場景');prev.textContent='‹';
        const track=node('div',null,carousel,'city-scene-track');
        scenes.forEach(([title,art],index)=>{
            const button=action(track,'',()=>pick(index),'city-scene-thumb');
            const image=node('img',null,button);image.src=art;image.alt='';image.loading='lazy';
            node('span',title,button,'visually-hidden');
            button.setAttribute('aria-pressed',String(String(index)===select.value));
            sceneButtons.push(button);
        });
        const next=action(carousel,'',()=>pick(Number(select.value)+1),'city-scene-arrow');
        next.setAttribute('aria-label','下一個場景');next.textContent='›';
        const status=node('p',null,content,'node-note');status.setAttribute('aria-live','polite');
        const panelTabs=node('div',null,content,'city-panel-tabs');
        panelTabs.setAttribute('role','group');panelTabs.setAttribute('aria-label','建築面板');
        const panel=ctx.ui.cityPanel??'tools';
        for(const [id,title] of [['tools','建築工具'],['list','建築清單']]){
            const button=action(panelTabs,title,()=>{ctx.ui.cityPanel=id;ctx.redraw();},'city-panel-option');
            button.setAttribute('aria-pressed',String(panel===id));
        }
        const toolTiles=node('div',null,content,'city-tools');
        const shelf=node('div',null,content,'city-shelf');
        toolTiles.hidden=panel!=='tools';shelf.hidden=panel!=='list';
        const keyboard=sheetRow(content,'以格位編輯',{className:'city-keyboard',key:'city-keyboard'});
        const cells=node('div',null,keyboard,'growth-cells');
        cells.setAttribute('aria-label','城市配置');
        keyboard.row.hidden=true;
        const drawer=node('dialog',null,content,'corridor-sheet city-library-sheet');
        drawer.setAttribute('aria-label','城市素材庫');
        const drawerHeader=node('div',null,drawer,'corridor-sheet-head');
        node('h3','城市素材庫',drawerHeader);
        action(drawerHeader,'關閉',()=>drawer.close(),'node-text');
        let opener=null;
        const openLibrary=()=>{opener=document.activeElement;drawer.showModal();};
        drawer.addEventListener('close',()=>opener?.focus?.({preventScroll:true}));
        const placedHere=()=>{
            const id=ctx.ui.cityObject;
            return id!==undefined&&ctx.data.profile.cityLayout?.[select.value]?.[id]!==undefined?id:null;
        };
        for(const [icon,label,run] of [
            ['move','移動',()=>{
                if(!building){ctx.ui.cityBuild=true;ctx.redraw();return;}
                keyboard.row.click();
                status.textContent='在格位上選擇要放置或查看的位置。';
            }],
            ['rotate','復原',()=>{
                const record=history.undo.at(-1);
                if(!record||record.scene!==select.value){status.textContent='這個場景目前沒有可復原的配置。';return;}
                apply(record.id,record.from,'undo');
            }],
            ['trash','移除',()=>{
                const id=placedHere();
                if(id===null){status.textContent='請先在建築清單選擇一件已放在這個場景的物件。';return;}
                apply(id,null);
            }],
            ['check','完成',()=>{ctx.ui.cityBuild=false;ctx.redraw();}]
        ]){
            const tile=action(toolTiles,'',run,'city-tool');
            tile.innerHTML=glyph(icon)+'<span>'+label+'</span>';
        }
        const list=node('div',null,drawer,'growth-objects');
        action(shelf,'開啟素材庫',openLibrary,'city-shelf-open');
        const catalogSlot=node('div',null,drawer,'city-catalog');
        const browseAll=action(catalogSlot,'瀏覽全部 81 件素材',async()=>{
            browseAll.remove();
            const pending=node('p','讀取素材…',catalogSlot,'node-note');
            try{
                const response=await fetch('assets/city/library.json');
                if(!response.ok)throw new Error('unavailable');
                const rows=await response.json();
                pending.remove();
                for(const [kind,label] of [['Buildings','建築'],['Terrain','地形'],['Transportation','交通'],['Nature','自然'],['Furniture','街道物件']]){
                    const category=rows.filter(row=>row.category===kind);
                    node('h4',label+' '+category.length,catalogSlot,'node-section-title');
                    const grid=node('div',null,catalogSlot,'city-catalog-grid');
                    for(const row of category){
                        const tile=node('figure',null,grid);
                        const img=node('img',null,tile);img.src=row.src;img.alt='';img.loading='lazy';
                        node('figcaption',row.name,tile);
                    }
                }
            }catch{pending.textContent='目前無法讀取素材，可稍後再試。';}
        },'node-row');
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
        const shelfGrid=node('div',null,shelf,'city-shelf-grid');
        for(const item of items){
            const thumb=action(shelfGrid,'',()=>{
                if(!item.unlocked){details(item);return;}
                ctx.ui.cityObject=item.id;
                for(const button of shelfGrid.querySelectorAll('[aria-pressed]'))button.setAttribute('aria-pressed',String(button===thumb));
                status.textContent='已選擇 '+item.title+'，'+(building?'請用「移動」選擇格位。':'切換到編輯即可放置。');
            },'city-shelf-item'+(item.unlocked?'':' is-locked'));
            if(item.art&&item.unlocked){const image=node('img',null,thumb);image.src=item.art;image.alt='';image.loading='lazy';}
            else thumb.innerHTML=glyph('lock');
            node('span',item.unlocked?item.title:item.title+'（未解鎖）',thumb,'visually-hidden');
            if(item.unlocked)thumb.setAttribute('aria-pressed',String(ctx.ui.cityObject===item.id));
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
        const companion=card(content,roleNames[ctx.data.profile.role]+'的旅行回憶',null,'cream');companion.classList.add('city-companion');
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
