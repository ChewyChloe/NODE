import {dropHedges} from './place-facts.js';
const tiers=[30,60,90,180];
export function chooseGuideLength(available,preferred=90){
    const ceiling=Number.isFinite(available)?Math.min(available,preferred):preferred;
    return tiers.filter(length=>length<=ceiling).at(-1)??null;
}
export function guideText(station,place,seconds){
    const summary=dropHedges(place?.summary);
    if(!seconds||!summary)return '';
    const story=[summary];
    // How to get there is read only when it says something; "check the source" lines are not a guide.
    if(seconds>=60&&place.approach&&!/依來源確認/.test(place.approach))story.push('探索方式：'+place.approach);
    if(seconds>=90&&place.hours)story.push('館方一般時段為'+place.hours+'。');
    if(seconds>=180)story.push('資料類型為'+place.type+'，位於'+place.district+'。');
    return story.join('\n\n');
}
