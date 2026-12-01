export const roleNames = {
    green_explorer:'綠寶',yellow_cloud:'淡黃雲朵',pink_traveler:'粉紅旅人',blue_mapper:'藍色地圖員',
    purple_photographer:'紫色攝影師',orange_observer:'橘色觀察員',mint_flag_guide:'薄荷旗手',yellow_star_companion:'黃星旅伴'
};
const legacyRoles={green:'green_explorer',pink:'pink_traveler',sun:'yellow_star_companion'};
export const roleId = id => Object.hasOwn(legacyRoles,id)?legacyRoles[id]:id;
export const moods = {
    idle:'今天也照自己的步調走。',blink:'眨眼',tap:'嗨！我在這裡。',wave:'嗨！',happy:'這一站值得記住！',
    thinking:'正在想一想。',surprised:'咦？',exploring:'慢慢走，記得留時間。',walking:'往下一站走。',
    rest:'休息一下。',sleep:'晚安。',traffic:'先照顧原定行程。',
    task:'任務完成，替你留一枚紀念。',stamp:'新印章入冊！',
    rain:'下雨了，記得帶傘。',sun:'晴朗的時候，慢慢走。'
};
export const moodArtwork = {
    idle:['idle'],blink:['wink','idle'],tap:['wave','idle','greet'],wave:['wave','idle','greet'],
    happy:['happy','idle','pop'],thinking:['thinking','idle','tilt'],surprised:['surprised','idle','pop'],
    exploring:['exploring','idle','tilt'],walking:['walking','idle','step'],rest:['rest','idle'],sleep:['sleep','rest'],
    traffic:['traffic','idle'],task:['success','idle','celebrate'],stamp:['stamp','success','celebrate'],
    rain:['rain','rest'],sun:['sun','happy']
};
export const assetStates = ['idle','happy','laugh','wave','wink','surprised','thinking','exploring','walking','success','rest','sleep'];
export const reviewHolds = {
    yellow_cloud:['walking'],
    pink_traveler:['exploring','walking'],
    purple_photographer:['wave'],
    orange_observer:['walking'],
    mint_flag_guide:['wave']
};
export function assetStatus(role,pose) {
    if(!assetStates.includes(pose))return 'MISSING_ASSET';
    return reviewHolds[role]?.includes(pose)?'NEEDS_REVIEW':'AVAILABLE';
}
export function resolveCompanion(role,mood){
    const normalized=roleId(role);
    if(!Object.hasOwn(roleNames,normalized))return null;
    const [requested,fallback,motion]=Object.hasOwn(moodArtwork,mood)?moodArtwork[mood]:moodArtwork.idle;
    const status=assetStatus(normalized,requested);
    const pose=status==='AVAILABLE'?requested:assetStatus(normalized,fallback)==='AVAILABLE'?fallback:'idle';
    return {role:normalized,pose,requested,status,motion,src:'assets/characters/'+normalized+'/'+pose+'.png'};
}
export function transition(current,event) {
    if (event==='traffic') return 'traffic';
    if (current==='traffic' && event!=='idle') return current;
    return Object.hasOwn(moods,event) ? event : current;
}
