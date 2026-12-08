// Sticker layout math, kept free of DOM so it can be tested.
export const MIN_SCALE=0.15;
export const MAX_SCALE=6;
const clampScale=value=>Math.min(MAX_SCALE,Math.max(MIN_SCALE,value));

export function createSticker({id,label,width,height,x=540,y=760,scale=1,rotation=0,kind='asset',photo=false}){
    return {id,label,width,height,x,y,scale:clampScale(scale),rotation,kind,photo};
}

/** Topmost sticker under the point, accounting for rotation and scale. */
export function hitTest(stickers,px,py){
    for(let i=stickers.length-1;i>=0;i--){
        const s=stickers[i];
        const dx=px-s.x,dy=py-s.y;
        const cos=Math.cos(-s.rotation),sin=Math.sin(-s.rotation);
        const lx=dx*cos-dy*sin,ly=dx*sin+dy*cos;
        if(Math.abs(lx)<=s.width*s.scale/2&&Math.abs(ly)<=s.height*s.scale/2)return s;
    }
    return null;
}

export function moveSticker(s,dx,dy,bounds={width:1080,height:1920}){
    return {...s,x:Math.min(bounds.width,Math.max(0,s.x+dx)),y:Math.min(bounds.height,Math.max(0,s.y+dy))};
}
export function scaleSticker(s,factor){return {...s,scale:clampScale(s.scale*factor)};}
export function rotateSticker(s,radians){
    const full=Math.PI*2;
    return {...s,rotation:((s.rotation+radians)%full+full)%full};
}

/** Two-finger gesture: scale by the distance ratio, rotate by the angle change, follow the midpoint. */
export function pinch(s,[a0,b0],[a1,b1]){
    const dist=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y);
    const angle=(p,q)=>Math.atan2(q.y-p.y,q.x-p.x);
    const mid=(p,q)=>({x:(p.x+q.x)/2,y:(p.y+q.y)/2});
    const before=dist(a0,b0)||1;
    let next=scaleSticker(s,dist(a1,b1)/before);
    next=rotateSticker(next,angle(a1,b1)-angle(a0,b0));
    const m0=mid(a0,b0),m1=mid(a1,b1);
    return moveSticker(next,m1.x-m0.x,m1.y-m0.y);
}

export function reorder(stickers,id,step){
    const index=stickers.findIndex(s=>s.id===id);
    const target=index+step;
    if(index<0||target<0||target>=stickers.length)return stickers;
    const copy=[...stickers];
    [copy[index],copy[target]]=[copy[target],copy[index]];
    return copy;
}

/** Initial size so a new sticker is clearly visible but does not cover the card. */
export function fitScale(width,height,target=420){
    return clampScale(target/Math.max(width,height));
}
