/** 桃園探索任務與徽章 (12). Badge art and wording come from the supplied mission set;
 *  every unlock is tied to evidence already stored on this device:
 *  - a device check-in within 70 m of the place (origin 'device', kind 'visit'; manual notes never count),
 *  - plus the user's own action: a story marked as read, a favourite, a picture-book page, or a guarded journey.
 *  Each mission also lists its steps (icon, label, own check) so progress shows as icons instead of a sentence.
 *  內壢庄 has no single site, so its check-in is the 內壢車站 station check-in. */
import {TY} from '../local/domain.js';

const ZHONGPING_SHOPS='tour-attraction_376430000a_000967';
const at=(data,place)=>data.visits.find(row=>row.origin==='device'&&row.kind==='visit'&&row.place===place);
const atStation=(data,station)=>data.visits.find(row=>row.origin==='device'&&row.kind==='visit'&&row.station===station&&!row.place);
const read=(data,story)=>(data.profile.storyReads??[]).includes(story);
const saved=(data,ids)=>data.favorites.some(row=>ids.includes(row.place));
const wroteAfter=(data,visit,place)=>visit&&data.entries.some(row=>(row.text||row.photo)&&row.date>=visit.date&&(!place||row.place===place));
const guardedCampusTrip=data=>data.journeys.find(row=>row.status==='completed'&&(row.stationId==='ncu'||/中央大學/.test(row.destination??''))&&
    (row.history??[]).some(step=>step.state==='commuting'));
const stationPlaces=(catalog,station)=>(catalog?.places??[]).filter(row=>row.station===station).map(row=>row.id);

export const MISSIONS=[
    {id:'train-ticket',title:'鐵道時光旅人',place:'桃園軌道願景館',story:'rail-vision',condition:'到場打卡並讀完鐵道倉庫的故事',
        steps:[['pin','到場打卡',d=>!!at(d,TY.rail)],['book','讀完故事',d=>read(d,'rail-vision')]],
        check:data=>{const v=at(data,TY.rail);return v&&read(data,'rail-vision')?v:null;}},
    {id:'art-palette',title:'巷弄藝遊家',place:'桃園77藝文町',story:'art-77',condition:'到場打卡，並收藏一處桃園站周邊的地方',
        steps:[['pin','到場打卡',d=>!!at(d,TY.art77)],['bookmark','收藏一處桃園站周邊',(d,c)=>saved(d,stationPlaces(c,'taoyuan'))]],
        check:(data,catalog)=>{const v=at(data,TY.art77);return v&&saved(data,stationPlaces(catalog,'taoyuan'))?v:null;}},
    {id:'temple-lantern',title:'舊城尋蹤者',place:'景福宮',story:'jingfu-temple',condition:'到場打卡並讀完地方信仰的故事',
        steps:[['pin','到場打卡',d=>!!at(d,TY.jingfu)],['book','讀完故事',d=>read(d,'jingfu-temple')]],
        check:data=>{const v=at(data,TY.jingfu);return v&&read(data,'jingfu-temple')?v:null;}},
    {id:'book-pen',title:'城市拾字人',place:'桃園文學館',story:'literature',condition:'到場打卡，並在繪本寫下一句這裡的旅途感想',
        steps:[['pin','到場打卡',d=>!!at(d,TY.literature)],['pencil','在繪本寫一句感想',d=>!!wroteAfter(d,at(d,TY.literature),TY.literature)]],
        check:data=>{const v=at(data,TY.literature);return wroteAfter(data,v,TY.literature)?v:null;}},
    {id:'rice-farmhouse',title:'庄頭尋根者',place:'內壢庄',story:'neili-village',condition:'閱讀十二庄歷史並完成一筆內壢探索紀錄（內壢車站定位打卡）',
        steps:[['train','內壢車站定位打卡',d=>!!atStation(d,'neili')],['book','讀完十二庄歷史',d=>read(d,'neili-village')]],
        check:data=>{const v=atStation(data,'neili');return v&&read(data,'neili-village')?v:null;}},
    {id:'park-bench',title:'日常慢遊者',place:'內壢文化公園',story:'neili-park',condition:'打卡並記錄一次公園散步',
        steps:[['pin','到場打卡',d=>!!at(d,TY.neiliPark)],['pencil','記錄一次散步',d=>!!wroteAfter(d,at(d,TY.neiliPark),TY.neiliPark)]],
        check:data=>{const v=at(data,TY.neiliPark);return wroteAfter(data,v,TY.neiliPark)?v:null;}},
    {id:'heritage-door',title:'老屋記憶家',place:'中平路故事館',story:'zhongping-story',condition:'到場打卡，並收藏中平路故事館',
        steps:[['pin','到場打卡',d=>!!at(d,TY.zhongping)],['bookmark','收藏故事館',d=>saved(d,[TY.zhongping])]],
        check:data=>{const v=at(data,TY.zhongping);return v&&saved(data,[TY.zhongping])?v:null;}},
    {id:'historic-window',title:'歷史拾光者',place:'壢景町',story:'lijing',condition:'到場打卡並讀完宿舍群的歷史',
        steps:[['pin','到場打卡',d=>!!at(d,TY.lijing)],['book','讀完故事',d=>read(d,'lijing')]],
        check:data=>{const v=at(data,TY.lijing);return v&&read(data,'lijing')?v:null;}},
    {id:'storybook-tree',title:'森林讀旅人',place:'壢小故事森林',story:'lixiao-forest',condition:'到場打卡，並新增一頁旅行繪本',
        steps:[['pin','到場打卡',d=>!!at(d,TY.lixiao)],['pencil','新增一頁繪本',d=>!!wroteAfter(d,at(d,TY.lixiao))]],
        check:data=>{const v=at(data,TY.lixiao);return wroteAfter(data,v)?v:null;}},
    {id:'river-bridge',title:'水岸漫遊者',place:'老街溪河川教育中心',story:'laojie-river',condition:'在老街溪河川教育中心完成一筆定位打卡',
        steps:[['pin','到場打卡',d=>!!at(d,TY.river)]],
        check:data=>at(data,TY.river)??null},
    {id:'market-shop',title:'街角發現家',place:'中平路商圈',story:'zhongping-shops',condition:'到商圈打卡，並收藏一處中壢站周邊的地方',
        steps:[['pin','到商圈打卡',d=>!!at(d,ZHONGPING_SHOPS)],['bookmark','收藏一處中壢站周邊',(d,c)=>saved(d,stationPlaces(c,'zhongli'))]],
        check:(data,catalog)=>{const v=at(data,ZHONGPING_SHOPS);return v&&saved(data,stationPlaces(catalog,'zhongli'))?v:null;}},
    {id:'campus-gate',title:'校園領航員',place:'國立中央大學',story:null,condition:'完成一次有行程守護的通勤，終點為中央大學',
        steps:[['shield','行程守護通勤到中央大學',d=>!!guardedCampusTrip(d)]],
        check:data=>guardedCampusTrip(data)??null}
].map(row=>({...row,badge:'assets/taoyuan/badges/'+row.id+'.webp'}));

export function missionProgress(data,catalog){
    return MISSIONS.map(({check,steps,...row})=>{
        const proof=row.pending?null:check(data,catalog);
        return {...row,steps:steps.map(([icon,label,done])=>({icon,label,done:!row.pending&&Boolean(done(data,catalog))})),complete:!!proof,date:proof?.date??(proof?.history?.at(-1)?.at?new Date(proof.history.at(-1).at).toISOString().slice(0,10):null)};
    });
}
