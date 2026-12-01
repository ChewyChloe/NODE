const tiers=[30,60,90,180];
export function chooseGuideLength(available,preferred=90){
    const ceiling=Number.isFinite(available)?Math.min(available,preferred):preferred;
    return tiers.filter(length=>length<=ceiling).at(-1)??null;
}
export const guideTiers={30:'短導覽',60:'一般導覽',90:'完整導覽',180:'深度閱讀'};
export function guideText(station,place,seconds){
    if(!seconds||!place?.summary)return '';
    const story=[place.summary];
    if(seconds>=60&&place.approach)story.push('探索方式：'+place.approach);
    if(seconds>=90)story.push('這個地方的資料關聯站為'+station.name+'。'+(place.hours?
        '館方一般時段為'+place.hours+'。當日狀態仍須確認。':'出發前請查看地方來源確認開放狀況。'));
    if(seconds>=180)story.push('資料類型為'+place.type+'，位於'+place.district+'。本篇的地理關聯供規劃使用。插畫為場景示意。');
    return story.join('\n\n');
}
