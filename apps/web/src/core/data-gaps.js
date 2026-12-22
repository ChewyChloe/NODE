// 補資料清單：哪些景點缺資料、哪些最常被查。查詢次數只留在這台裝置，只有景點編號與次數，沒有時間或位置。
import {node,action,field} from '../local/ui.js';
import {loadPlaceData} from '../repository.js';

const KEY='node.lookups.v1',LIMIT=600;
export const FIELDS=['營業時間','分星期時段','費用','無障礙設施','停車資訊','電話'];
export const STATUSES=['待補','待確認','已更新'];
const YEAR=365*86400000;

export function readLookups(storage=globalThis.localStorage){
    try{
        const value=JSON.parse(storage?.getItem(KEY)??'{}');
        return Object.fromEntries(Object.entries(value).filter(([id,n])=>id.length<=80&&Number.isInteger(n)&&n>0).slice(0,LIMIT));
    }catch{return {};}
}
export function recordLookup(id,storage=globalThis.localStorage){
    if(typeof id!=='string'||!id||id.length>80)return;
    const counts=readLookups(storage);
    if(!(id in counts)&&Object.keys(counts).length>=LIMIT)return;
    counts[id]=(counts[id]??0)+1;
    try{storage?.setItem(KEY,JSON.stringify(counts));}catch{}
}
export function clearLookups(storage=globalThis.localStorage){try{storage?.removeItem(KEY);}catch{}}

/** 待補＝有欄位沒資料；待確認＝只有文字時間或超過一年沒更新；已更新＝都有且一年內更新過。 */
export function gapStatus(place,now=Date.now()){
    const missing=place.missing??[];
    if(missing.some(name=>name!=='分星期時段'))return '待補';
    const updated=Date.parse(place.cityUpdated??place.sourceUpdated??'');
    return missing.length||!Number.isFinite(updated)||now-updated>YEAR?'待確認':'已更新';
}
/** Curated corridor places carry no missing list of their own, so derive it from what they show. */
export function withMissing(place){
    if(place.missing)return place;
    return {...place,missing:[['營業時間',place.hours],['費用',place.ticket||place.price===0||place.admission],['無障礙設施',place.accessible]]
        .filter(([,known])=>!known).map(([name])=>name)};
}
export function gapRows(places,lookups={},now=Date.now()){
    return places.map(withMissing).map(place=>({id:place.id,name:place.name,district:place.district??'',missing:place.missing,
        status:gapStatus(place,now),lookups:lookups[place.id]??0,updated:(place.cityUpdated??place.sourceUpdated??'').slice(0,10),source:place.cityUrl??place.source??''}))
        .sort((a,b)=>b.lookups-a.lookups||b.missing.length-a.missing.length||a.name.localeCompare(b.name,'zh-Hant'));
}
/** Totals only: safe to hand to the city, nothing about the person or when they looked. */
export function gapSummary(rows){
    return {places:rows.length,lookups:rows.reduce((sum,row)=>sum+row.lookups,0),
        status:Object.fromEntries(STATUSES.map(name=>[name,rows.filter(row=>row.status===name).length])),
        missing:Object.fromEntries(FIELDS.map(name=>[name,rows.filter(row=>row.missing.includes(name)).length]))};
}
// A leading = + - @ would run as a formula in a spreadsheet.
const cell=value=>'"'+String(value).replace(/^(?=[=+\-@\t\r])/,"'").replaceAll('"','""')+'"';
export function gapCSV(rows){
    return '\ufeff'+[['優先順序','景點','行政區','狀態','缺漏欄位','本機查詢次數','資料更新日','來源'],
        ...rows.map((row,i)=>[i+1,row.name,row.district,row.status,row.missing.join('、'),row.lookups,row.updated,row.source])]
        .map(line=>line.map(cell).join(',')).join('\r\n')+'\r\n';
}
function download(name,type,text){
    const url=URL.createObjectURL(new Blob([text],{type}));
    const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export function dataGaps(parent,ctx){
    const state=ctx.ui.gaps??={status:'待補',field:'',district:'',limit:20};
    node('p','整理哪些景點還缺資料，常被查的排前面。查詢次數只存在這台裝置，不會上傳；要提供給市府時，由你自己匯出。',parent,'node-note');
    const host=node('div',null,parent,'gap-host');
    const loading=node('p','正在整理景點資料…',host,'node-note');loading.setAttribute('role','status');
    Promise.all([fetch('assets/data/taoyuan-places.json').then(r=>r.ok?r.json():Promise.reject()),loadPlaceData()]).then(([catalog,local])=>{
        if(!host.isConnected)return;
        loading.remove();
        const known=new Set(catalog.places.map(row=>row.id));
        const curated=local.places.filter(row=>['taoyuan','neili','zhongli'].includes(row.station)&&!known.has(row.id));
        const rows=gapRows([...catalog.places,...curated],readLookups());
        const total=gapSummary(rows);
        const tiles=node('dl',null,host,'gap-tiles');
        for(const name of STATUSES){const tile=node('div',null,tiles);node('dt',name,tile);node('dd',total.status[name]+' 個',tile);}
        const controls=node('div',null,host,'gap-controls');
        const pick=(label,name,options)=>{const input=field(controls,label,name,{options:options.map(value=>[value,value||'全部']),value:state[name]});
            input.value=state[name];input.addEventListener('change',()=>{state[name]=input.value;state.limit=20;draw();});};
        pick('狀態','status',['',...STATUSES]);
        pick('缺哪個欄位','field',['',...FIELDS]);
        pick('行政區','district',['',...Object.keys(catalog.districts)]);
        const count=node('p',null,host,'node-note');count.setAttribute('role','status');
        const list=node('ol',null,host,'gap-list');
        const more=action(host,'再看 20 個',()=>{state.limit+=20;draw();},'node-text');
        const shown=()=>rows.filter(row=>(!state.status||row.status===state.status)&&(!state.field||row.missing.includes(state.field))&&(!state.district||row.district===state.district));
        function draw(){
            const result=shown();
            count.textContent=result.length?'共 '+result.length+' 個景點':'沒有符合條件的景點';
            list.replaceChildren();
            for(const row of result.slice(0,state.limit)){
                const item=node('li',null,list);
                const head=node('div',null,item,'gap-head');node('strong',row.name,head);node('span',row.status,head,'gap-status');
                node('p',[row.district,row.lookups?'查過 '+row.lookups+' 次':'',row.updated?'更新 '+row.updated:'更新日未提供'].filter(Boolean).join('・'),item);
                if(row.missing.length)node('p','缺：'+row.missing.join('、'),item,'gap-missing');
            }
            more.hidden=result.length<=state.limit;
        }
        draw();
        const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});
        const tools=node('div',null,host,'gap-tools');
        action(tools,'匯出 CSV',()=>download('node-data-gaps-'+today+'.csv','text/csv;charset=utf-8',gapCSV(shown())),'node-text lime');
        action(tools,'匯出 JSON',()=>download('node-data-gaps-'+today+'.json','application/json',JSON.stringify({generatedOn:today,source:catalog.cityFeed,
            filters:{status:state.status,field:state.field,district:state.district},summary:gapSummary(shown()),places:shown()},null,2)),'node-text');
        action(tools,'清除查詢次數',()=>{clearLookups();ctx.redraw();},'node-text');
    }).catch(()=>{if(host.isConnected)loading.textContent='景點資料暫時讀不到，請稍後再試。';});
}
