// Image files enter through this manifest after visual approval.
// No screenshot-derived art is assigned to the new core views.
export const artwork=Object.freeze({});

export function appendArtwork(parent,slot){
    if(!Object.hasOwn(artwork,slot))return null;
    const {src,alt}=artwork[slot];
    const img=document.createElement('img');
    img.className='core-art';
    img.src=src;
    img.alt=alt;
    parent.append(img);
    return img;
}
