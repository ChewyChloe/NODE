// Story templates: a text-free background plus a layout whose layers name a data source.
// The renderer never invents values: a missing source leaves its layer (or number) empty.

export async function loadTemplate(url,fetcher=globalThis.fetch){
    const response=await fetcher(url);
    if(!response.ok)throw new Error('無法載入分享模板');
    return validateTemplate(await response.json());
}

const finite=value=>typeof value==='number'&&Number.isFinite(value);
export function validateTemplate(value){
    const ok=value&&typeof value.id==='string'&&finite(value.canvas?.width)&&finite(value.canvas?.height)&&
        typeof value.background==='string'&&Array.isArray(value.textLayers)&&value.textLayers.every(layer=>
            layer&&typeof layer.id==='string'&&typeof layer.source==='string'&&finite(layer.x)&&finite(layer.y)&&
            finite(layer.maxWidth)&&finite(layer.fontSize)&&(layer.source!=='fixed'||typeof layer.text==='string'));
    if(!ok)throw new Error('分享模板格式不正確');
    return value;
}

/** Resolve "style.tags.0" style paths against the data object. */
export function resolveSource(values,source){
    let current=values;
    for(const key of source.split('.')){
        if(current===null||typeof current!=='object'||!Object.hasOwn(current,key))return null;
        current=current[key];
    }
    return current??null;
}

export function layerValue(layer,values){
    if(layer.source==='fixed')return layer.text;
    const value=resolveSource(values,layer.source);
    if(layer.kind==='metric')return Number.isInteger(value)&&value>=0?value:null;
    return typeof value==='string'&&value.trim()?value:null;
}

function drawText(ctx,layer,text,font){
    const lines=text.split('\n').slice(0,layer.maxLines??1);
    const weight=layer.weight??800;
    let size=layer.fontSize;
    ctx.save();
    ctx.translate(layer.x,layer.y);
    ctx.transform(1,0,layer.skewX??0,1,0,0);
    ctx.fillStyle=layer.color;
    ctx.textAlign=layer.align??'center';
    ctx.textBaseline='middle';
    const setFont=()=>{ctx.font=weight+' '+size+'px '+font;};
    setFont();
    while(size>14&&Math.max(...lines.map(line=>ctx.measureText(line).width))>layer.maxWidth){size--;setFont();}
    const height=size*(layer.lineHeight??1.2);
    lines.forEach((line,index)=>ctx.fillText(line,0,(index-(lines.length-1)/2)*height));
    ctx.restore();
}

function drawMetric(ctx,layer,value,font){
    const parts=value===null
        ?[[layer.label,layer.fontSize,layer.color],['未記錄',layer.fontSize*0.62,layer.color]]
        :[[layer.label,layer.fontSize,layer.color],[String(value),layer.numberSize,layer.numberColor],[layer.unit,layer.fontSize,layer.color]];
    let scale=1;
    const widthAt=()=>parts.reduce((sum,[text,size])=>{ctx.font='800 '+size*scale+'px '+font;return sum+ctx.measureText(text).width;},0)+8*scale*(parts.length-1);
    while(widthAt()>layer.maxWidth&&scale>0.35)scale-=0.02;
    let x=layer.x-widthAt()/2;
    ctx.save();
    ctx.textBaseline='middle';ctx.textAlign='left';
    for(const [text,size,color] of parts){
        ctx.font='800 '+size*scale+'px '+font;
        ctx.fillStyle=color;
        ctx.fillText(text,x,layer.y);
        x+=ctx.measureText(text).width+8*scale;
    }
    ctx.restore();
}

/** Draw every text layer. `skip` lets the editor hide text while arranging stickers. */
export function drawTextLayers(ctx,template,values,{skip=()=>false}={}){
    const font=template.font??'sans-serif';
    for(const layer of template.textLayers){
        if(skip(layer))continue;
        const value=layerValue(layer,values);
        if(layer.kind==='metric')drawMetric(ctx,layer,value,font);
        else if(value!==null)drawText(ctx,layer,value,font);
    }
}
