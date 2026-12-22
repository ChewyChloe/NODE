// Reads text from a picture on this device. The engine (about 6 MB) is served with the app and
// fetched only when someone asks for it; the picture is never uploaded.
import {findGrid,tidyText,timetableLines} from './timetable-grid.js';

const BASE=new URL('../../assets/ocr/',import.meta.url).href;
const LIMIT=90000;
let running=false;

async function canvasFrom(file){
    const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
    try{
        if(bitmap.width*bitmap.height>40_000_000)throw new Error('圖片太大，請先裁切或縮小。');
        // Small print needs enlarging; huge photos only slow the phone down.
        const scale=Math.min(2,Math.max(1400/bitmap.width,.2),2200/Math.max(bitmap.width,bitmap.height));
        const canvas=document.createElement('canvas');
        canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
        const paint=canvas.getContext('2d',{willReadFrequently:true});
        paint.fillStyle='#fff';paint.fillRect(0,0,canvas.width,canvas.height);
        paint.drawImage(bitmap,0,0,canvas.width,canvas.height);
        return canvas;
    }finally{bitmap.close();}
}
function greyOf(canvas){
    const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    const grey=new Uint8Array(canvas.width*canvas.height);
    for(let i=0;i<grey.length;i++)grey[i]=(data[i*4]*299+data[i*4+1]*587+data[i*4+2]*114)/1000;
    return grey;
}
function cellCanvas(canvas,grey,left,top,right,bottom){
    const inset=5,x=left+inset,y=top+inset,width=right-left-inset*2,height=bottom-top-inset*2;
    if(width<12||height<12)return null;
    let low=255,high=0;
    for(let row=y;row<y+height;row+=2)for(let column=x;column<x+width;column+=2){
        const value=grey[row*canvas.width+column];if(value<low)low=value;if(value>high)high=value;
    }
    if(high-low<50)return null;
    const scale=Math.max(1,Math.min(2,160/width)),cell=document.createElement('canvas'),margin=14;
    cell.width=Math.round(width*scale)+margin*2;cell.height=Math.round(height*scale)+margin*2;
    const paint=cell.getContext('2d');
    const [red,green,blue]=canvas.getContext('2d').getImageData(x,y,1,1).data;
    paint.fillStyle=`rgb(${red},${green},${blue})`;paint.fillRect(0,0,cell.width,cell.height);
    paint.drawImage(canvas,x,y,width,height,margin,margin,width*scale,height*scale);
    return cell;
}

/** mode: text (poster), sparse (signs) or table (timetable). Returns {text, confidence, timetable?}. */
export async function readPicture(file,mode='text',onProgress=()=>{}){
    if(running)throw new Error('上一張圖片還在辨識，請稍候。');
    if(!globalThis.WebAssembly||!globalThis.createImageBitmap)throw new Error('這個瀏覽器不支援圖片辨識，請手動填寫。');
    running=true;
    let worker,timer,expired=false;
    try{
        onProgress('正在準備辨識工具，第一次約需下載 6 MB…');
        const canvas=await canvasFrom(file);
        const {default:engine}=await import(BASE+'tesseract.esm.min.js');
        const work=(async()=>{
            worker=await engine.createWorker('chi_tra',1,{workerPath:BASE+'worker.min.js',corePath:BASE.slice(0,-1),langPath:BASE.slice(0,-1),
                workerBlobURL:false,errorHandler:()=>{}});
            if(expired){await worker.terminate();throw new Error('expired');}
            const read=async(image,mode)=>{
                await worker.setParameters({tessedit_pageseg_mode:mode});
                const {data}=await worker.recognize(image);
                return {text:tidyText(data.text),confidence:data.confidence};
            };
            if(mode==='table'){
                const grey=greyOf(canvas),grid=findGrid(grey,canvas.width,canvas.height);
                if(grid){
                    const cells=[],scores=[];
                    for(const [index,cell] of grid.cells.entries()){
                        onProgress('正在辨識第 '+(index+1)+' / '+grid.cells.length+' 格…');
                        const image=cellCanvas(canvas,grey,grid.columns[cell.column],grid.rows[cell.row],grid.columns[cell.column+1],grid.rows[cell.lastRow+1]);
                        const result=image?await read(image,'6'):{text:''};
                        if(result.text)scores.push(result.confidence);
                        cells.push({...cell,text:result.text});
                    }
                    const timetable=timetableLines(cells);
                    if(timetable.lines.length)return {text:timetable.lines.join('\n'),timetable,
                        confidence:Math.round(scores.reduce((sum,value)=>sum+value,0)/scores.length)};
                }
            }
            onProgress('正在辨識文字…');
            const result=await read(canvas,mode==='sparse'?'11':'3');
            return {text:result.text.slice(0,6000),confidence:Math.round(result.confidence)};
        })();
        return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(new Error('辨識超過 90 秒，已停止。請裁切圖片後再試，或手動填寫。'));},LIMIT);})]);
    }catch(error){
        if(/fetch|import|network|load/i.test(error?.message??''))throw new Error('辨識工具下載失敗，請確認網路後再試，或手動填寫。');
        throw error instanceof Error?error:new Error('圖片辨識沒有完成，請手動填寫。');
    }finally{clearTimeout(timer);running=false;worker?.terminate();}
}
