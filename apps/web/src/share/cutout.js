// On-device background removal with U²-Net (u2netp, Apache-2.0) on onnxruntime-web (MIT).
// Photos never leave the device. The runtime and model load only when the person asks for a cut-out.
const SIZE=320;
const MEAN=[0.485,0.456,0.406];
const STD=[0.229,0.224,0.225];
const base=new URL('../../assets/',import.meta.url);
let session=null;

/** RGBA pixels at SIZE×SIZE to a 1×3×SIZE×SIZE float tensor, normalized as U²-Net expects. */
export function toTensorData(rgba){
    const plane=SIZE*SIZE;
    const out=new Float32Array(3*plane);
    let max=0;
    for(let i=0;i<plane;i++)for(let c=0;c<3;c++)max=Math.max(max,rgba[i*4+c]);
    max=max||1;
    for(let i=0;i<plane;i++)for(let c=0;c<3;c++)out[c*plane+i]=(rgba[i*4+c]/max-MEAN[c])/STD[c];
    return out;
}

/** Min-max normalize the saliency map to 0–255 alpha with a soft edge. */
export function maskToAlpha(mask){
    let min=Infinity,max=-Infinity;
    for(const value of mask){if(value<min)min=value;if(value>max)max=value;}
    const range=max-min||1;
    const alpha=new Uint8ClampedArray(mask.length);
    for(let i=0;i<mask.length;i++){
        const v=(mask[i]-min)/range;
        alpha[i]=Math.round(Math.min(1,Math.max(0,(v-0.15)/0.7))*255);
    }
    return alpha;
}

/** Bounding box of pixels above the alpha threshold, or null when nothing remains. */
export function alphaBounds(rgba,width,height,threshold=24){
    let left=width,top=height,right=-1,bottom=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
        if(rgba[(y*width+x)*4+3]>threshold){
            if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;
        }
    }
    return right<0?null:{x:left,y:top,width:right-left+1,height:bottom-top+1};
}

async function loadSession(){
    if(session)return session;
    const ort=await import(new URL('vendor/onnxruntime-web/ort.wasm.min.mjs',base).href);
    ort.env.wasm.wasmPaths=new URL('vendor/onnxruntime-web/',base).href;
    ort.env.wasm.numThreads=globalThis.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1;
    const created=await ort.InferenceSession.create(new URL('models/u2netp.onnx',base).href,{executionProviders:['wasm']});
    session={ort,model:created};
    return session;
}

function canvasOf(width,height){
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    return canvas;
}

/** Scale an image down so its longer side is at most `limit` pixels. */
export function fitImage(image,limit=1024){
    const scale=Math.min(1,limit/Math.max(image.naturalWidth||image.width,image.naturalHeight||image.height));
    const canvas=canvasOf(Math.max(1,Math.round((image.naturalWidth||image.width)*scale)),Math.max(1,Math.round((image.naturalHeight||image.height)*scale)));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas;
}

/** Returns a cropped canvas with a transparent background, or throws when no subject is found. */
export async function removeBackground(image,onProgress=()=>{}){
    onProgress('正在載入去背模型（第一次約 20 MB）…');
    const {ort,model}=await loadSession();
    onProgress('正在辨識主體…');
    const source=fitImage(image);
    const small=canvasOf(SIZE,SIZE);
    const smallContext=small.getContext('2d',{willReadFrequently:true});
    smallContext.drawImage(source,0,0,SIZE,SIZE);
    const input=new ort.Tensor('float32',toTensorData(smallContext.getImageData(0,0,SIZE,SIZE).data),[1,3,SIZE,SIZE]);
    const output=await model.run({[model.inputNames[0]]:input});
    const mask=output[model.outputNames[0]].data;
    const alpha=maskToAlpha(mask);
    const maskCanvas=canvasOf(SIZE,SIZE);
    const maskContext=maskCanvas.getContext('2d');
    const maskPixels=maskContext.createImageData(SIZE,SIZE);
    for(let i=0;i<alpha.length;i++){maskPixels.data[i*4+3]=alpha[i];}
    maskContext.putImageData(maskPixels,0,0);
    const result=canvasOf(source.width,source.height);
    const context=result.getContext('2d',{willReadFrequently:true});
    context.drawImage(maskCanvas,0,0,result.width,result.height);
    context.globalCompositeOperation='source-in';
    context.drawImage(source,0,0);
    const bounds=alphaBounds(context.getImageData(0,0,result.width,result.height).data,result.width,result.height);
    if(!bounds||bounds.width*bounds.height<result.width*result.height*0.01)throw new Error('找不到明顯主體');
    const cropped=canvasOf(bounds.width,bounds.height);
    cropped.getContext('2d').drawImage(result,bounds.x,bounds.y,bounds.width,bounds.height,0,0,bounds.width,bounds.height);
    return cropped;
}

/** Sticker-style white outline around the opaque shape of `source`. */
export function addOutline(source,border=18,color='#FFFFFF'){
    const out=canvasOf(source.width+border*2,source.height+border*2);
    const context=out.getContext('2d');
    const steps=32;
    for(let i=0;i<steps;i++){
        const angle=i/steps*Math.PI*2;
        context.drawImage(source,border+Math.cos(angle)*border,border+Math.sin(angle)*border);
    }
    context.globalCompositeOperation='source-in';
    context.fillStyle=color;
    context.fillRect(0,0,out.width,out.height);
    context.globalCompositeOperation='source-over';
    context.drawImage(source,border,border);
    return out;
}

/** Fallback when no cut-out is wanted or possible: the photo inside a rounded white frame. */
export function framePhoto(image,border=22,radius=28){
    const photo=fitImage(image,900);
    const out=canvasOf(photo.width+border*2,photo.height+border*2);
    const context=out.getContext('2d');
    context.fillStyle='#FFFFFF';
    context.beginPath();context.roundRect(0,0,out.width,out.height,radius);context.fill();
    context.save();
    context.beginPath();context.roundRect(border,border,photo.width,photo.height,Math.max(4,radius-border/2));context.clip();
    context.drawImage(photo,border,border);
    context.restore();
    return out;
}
