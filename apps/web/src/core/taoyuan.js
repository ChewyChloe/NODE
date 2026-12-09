/** Phase-one Taoyuan stories (桃園、內壢、中壢). Data comes from assets/data/taoyuan-stories.json,
 *  built from 桃園觀光導覽網 by services/planning/tools/build_taoyuan_stories.py.
 *  Illustrations and stamps are separate images; every text line here is rendered as HTML text. */
let cache=null;
export function loadTaoyuanStories(){
    cache??=fetch(new URL('assets/data/taoyuan-stories.json',document.baseURI))
        .then(response=>response.ok?response.json():Promise.reject(new Error('stories '+response.status)))
        .catch(error=>{cache=null;throw error;});
    return cache;
}

/** Priority order for home and explore: rail warehouse, 77 dormitories, 中平路故事館, 壢小故事森林. */
export const FEATURED_STORIES=['rail-vision','art-77','zhongping-story','lixiao-forest','lijing','jingfu-temple','laojie-river','literature','zhongping-shops'];
export const TAOYUAN_STATIONS=['taoyuan','neili','zhongli'];

export const featuredStories=data=>FEATURED_STORIES.map(id=>data.stories.find(row=>row.id===id)).filter(Boolean);
export const storyForPlace=(data,placeId)=>data?.stories.find(row=>row.placeId&&row.placeId===placeId)??null;
export const storiesAtStation=(data,station)=>data.stories.filter(row=>row.station===station);
export const isVerified=story=>story?.status==='verified';

/** Picture for a story: the supplied illustration, always tagged as an illustration, never a photo. */
export const storyArt=story=>story?.art?{src:story.art,name:story.name,kind:'illustration'}:null;
