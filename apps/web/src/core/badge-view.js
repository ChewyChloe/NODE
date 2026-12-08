import {badgeProgress,claimBadge} from './badge-rules.js';
import {node,action,sheetRow} from '../local/ui.js';
import {stationById,placeById,localDay} from '../local/domain.js';
import {canUseArtwork} from './location-assets.js';

const labels={LOCKED:'尚未解鎖',IN_PROGRESS:'探索進行中',ACQUIRED:'已取得',UNCLAIMED:'尚未領取',
    LIMITED:'限定期間',HIDDEN:'隱藏成就',UNCONFIGURED:'取得條件待確認'};
const category={location:'地方印章',achievement:'成就徽章',souvenir:'旅程紀念收藏'};

export function badgeDetail(parent,{asset,ctx,source,preview=false,today=localDay()}){
    const state=badgeProgress(ctx.data,asset.id,today);
    const tile=node('article',null,parent,'badge-detail');
    tile.dataset.state=state.status;
    node('h3',state.status==='HIDDEN'&&!preview?'隱藏成就':asset.name,tile);
    node('p',category[asset.category]+'・'+labels[state.status],tile);
    if(state.status==='HIDDEN'&&!preview)return tile;
    if(canUseArtwork(asset,preview)){
        const image=node('img',null,tile,'badge-image');image.alt='';image.src=source;
    }
    if(!state.rule)return tile;
    node('p',state.rule.label,tile);
    if(state.rule.period)node('p',state.rule.period.start+' 至 '+state.rule.period.end,tile);
    const progress=node('progress',null,tile);
    progress.max=state.target;progress.value=state.count;progress.setAttribute('aria-label','徽章進度');
    node('p',state.count+'／'+state.target,tile);
    if(state.earnedOn)node('p','取得日期 '+state.earnedOn,tile);
    if(state.claimedOn)node('p','領取日期 '+state.claimedOn,tile);
    for(const key of ['station','place']){
        const value=state.rule[key];
        const related=key==='station'?stationById(value)?.name:placeById(value)?.name;
        if(related)node('p','關聯 '+related,tile);
    }
    const log=sheetRow(tile,'相關探索紀錄',{subtitle:state.relevant.length+' 筆',key:'badge-log-'+asset.id});
    for(const row of state.relevant)node('p',row.date+'・'+(stationById(row.station)?.name??'站點')+'・'+(row.origin==='manual'?'手動記錄':'定位紀錄'),log);
    if(state.status==='UNCLAIMED')action(tile,'領取收藏',()=>ctx.change(draft=>{
        if(!claimBadge(draft,asset.id,today))throw new Error('收藏已領取或條件尚未達成');
    },'已領取收藏','stamp'));
    if(state.status==='ACQUIRED'&&canUseArtwork(asset,preview)){
        const link=node('a','下載分享素材',tile);link.href=source;link.download=asset.slug+'.png';
    }
    return tile;
}
