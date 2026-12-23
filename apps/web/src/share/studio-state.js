// Share studio state that does not touch the DOM: edit history, text layers and the saved draft.

/** Undo/redo over immutable layer snapshots. */
export function createHistory(limit=60){
    let past=[],future=[];
    return {
        record(snapshot){past.push(snapshot);if(past.length>limit)past.shift();future=[];},
        undo(current){if(!past.length)return null;future.push(current);return past.pop();},
        redo(current){if(!future.length)return null;past.push(current);return future.pop();},
        get canUndo(){return past.length>0;},
        get canRedo(){return future.length>0;}
    };
}

export const TEXT_COLORS=[['#FFFFFF','白'],['#111111','黑'],['#FFE500','黃'],['#FF8600','橘'],['#F03A2E','紅'],['#FF72B6','粉紅'],['#8A5CF6','紫'],
    ['#2D5BFF','藍'],['#29C2F2','天藍'],['#1FA35B','綠'],['#C8F773','萊姆'],['#151739','深藍'],['#7A4A2B','棕'],['#FFF1C9','奶油'],['#9A9A9A','灰']];
export const isColor=value=>/^#[0-9a-f]{6}$/i.test(value??'');
/** Whether a colour is dark enough to need a light edge, or light writing on top of it. */
export function isDark(hex){
    const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    return .299*r+.587*g+.114*b<140;
}
export const TEXT_FONT='"Round","Noto Sans TC","PingFang TC",sans-serif';
const PAD=24;
const lineHeight=size=>Math.round(size*1.25);

/** Box size of a text layer; `measure(text,font)` returns a pixel width. */
export function textBox(layer,measure){
    const lines=layer.text.split('\n');
    const font=`900 ${layer.fontSize}px ${TEXT_FONT}`;
    const width=Math.max(...lines.map(line=>measure(line||' ',font)));
    return {width:Math.ceil(width)+PAD*2,height:lines.length*lineHeight(layer.fontSize)+PAD*2};
}

/** Draws a text layer centred on the origin; the caller applies position, rotation and scale. */
export function drawTextLayer(context,layer){
    const lines=layer.text.split('\n');
    const step=lineHeight(layer.fontSize);
    context.font=`900 ${layer.fontSize}px ${TEXT_FONT}`;
    context.textBaseline='middle';
    context.textAlign=layer.align;
    const inner=layer.width/2-PAD;
    const x=layer.align==='left'?-inner:layer.align==='right'?inner:0;
    const top=-(lines.length-1)*step/2;
    // A thin dark edge keeps light text readable on the bright template.
    context.lineJoin='round';
    context.lineWidth=Math.max(4,layer.fontSize/9);
    context.strokeStyle=isDark(layer.color)?'rgba(255,255,255,.85)':'rgba(21,23,57,.55)';
    context.fillStyle=layer.color;
    if(layer.boxed){
        // The colour fills a box behind the words, and the words turn black or white to stay readable.
        context.beginPath();
        context.roundRect(-layer.width/2,-layer.height/2,layer.width,layer.height,layer.fontSize*.3);
        context.fill();
        context.fillStyle=isDark(layer.color)?'#FFFFFF':'#111111';
    }
    lines.forEach((line,i)=>{
        if(!layer.boxed)context.strokeText(line,x,top+i*step);
        context.fillText(line,x,top+i*step);
    });
}

export const DRAFT_KEY='node.storyDraft.v1';
export const DRAFT_LIMIT=3_500_000;
const PERIODS=['week','month','all'];
const ALIGNS=['left','center','right'];
const finite=value=>typeof value==='number'&&Number.isFinite(value);

/** Keeps only well-formed layers from a stored draft; anything unexpected is dropped. */
export function parseDraft(text){
    let value;
    try{value=JSON.parse(text);}catch{return null;}
    if(!value||typeof value!=='object')return null;
    const layers=(Array.isArray(value.stickers)?value.stickers:[]).filter(s=>s&&typeof s.id==='string'&&
        ['x','y','scale','rotation','width','height'].every(key=>finite(s[key]))&&(
            s.kind==='text'?typeof s.text==='string'&&s.text.length<=200&&finite(s.fontSize)&&ALIGNS.includes(s.align)&&isColor(s.color)
            :typeof s.src==='string'&&(s.src.startsWith('assets/')||/^data:image\/(png|webp|jpeg);base64,/.test(s.src))));
    return {
        period:PERIODS.includes(value.period)?value.period:'month',
        styleId:typeof value.styleId==='string'?value.styleId:'',
        showText:value.showText!==false,
        stickers:layers,
        droppedPhotos:value.droppedPhotos===true
    };
}

/** Serialises a draft, leaving photos out when they would make it too large to store. */
export function serializeDraft({period,styleId,showText,stickers}){
    const keep=list=>({period,styleId,showText,stickers:list.map(({id,label,width,height,x,y,scale,rotation,kind,photo,src,text,fontSize,color,align,boxed})=>
        ({id,label,width,height,x,y,scale,rotation,kind,photo,src,text,fontSize,color,align,boxed}))});
    const full=JSON.stringify(keep(stickers));
    if(full.length<=DRAFT_LIMIT)return full;
    return JSON.stringify({...keep(stickers.filter(s=>!s.photo)),droppedPhotos:true});
}
