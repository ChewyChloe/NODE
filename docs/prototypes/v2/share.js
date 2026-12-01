import {scene,companion,stamp} from './art.js';
const ink='#4A3F35',secondary='#3D405B';
async function vectorImage(svg){const blob=new Blob([svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')],{type:'image/svg+xml'});const url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url);}}
function text(ctx,value,x,y,size=44,family='NodeUI',align='left'){ctx.font=`${size}px ${family}`;ctx.fillStyle=ink;ctx.textAlign=align;ctx.fillText(value,x,y);}
function line(ctx,x1,y1,x2,y2,color=ink,width=3){ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(x1,y1);ctx.bezierCurveTo(x1+(x2-x1)*.34,y1-2,x1+(x2-x1)*.66,y2+3,x2,y2);ctx.stroke();}
export async function drawShare(canvas,{direction,character,shareRoute}){
 await document.fonts.ready;
 const [land,friend,seal]=await Promise.all([vectorImage(scene(direction,character,'book',false)),vectorImage(companion(character,'calm',190)),vectorImage(stamp('book',false,120))]);
 if(!canvas.isConnected)return;
 const ctx=canvas.getContext('2d');ctx.clearRect(0,0,1080,1920);ctx.fillStyle='#FCFAF6';ctx.fillRect(0,0,1080,1920);
 // Deterministic paper grain only in the background, never over text.
 ctx.fillStyle='#8E795811';for(let i=0;i<1500;i++){const x=(i*137)%1080,y=(i*173)%1920;ctx.fillRect(x,y,1.5,1.5);}
 const phrases=[];const add=(value,x,y,size=44,family='NodeUI',align='left')=>{text(ctx,value,x,y,size,family,align);phrases.push(value);};
 if(direction==='pocket'){
  ctx.fillStyle='#E5EED8';ctx.fillRect(48,48,984,1824);ctx.fillStyle='#FCFAF6';ctx.fillRect(78,76,924,1768);line(ctx,146,112,146,1800,'#C9B9A4',2);
  add('節點・我的口袋散步簿',192,191,36);add('今天，留一點空白',192,322,62,'NodeRounded');add('給沒去過的地方。',192,410,62,'NodeRounded');
  ctx.drawImage(land,165,480,780,510);ctx.drawImage(friend,610,820,270,256);line(ctx,192,1135,918,1135,'#B6B5A0',2);
  add('不是走得很遠，',192,1255,44);add('是多認識了一個地方。',192,1330,44);ctx.drawImage(seal,192,1430,210,210);
  if(shareRoute)add('紙巷站旁・河岸小書屋',445,1540,34);add('熟悉的路上，還有沒去過的地方。',192,1720,27);
 }else if(direction==='garden'){
  ctx.fillStyle='#DFF0EA';ctx.beginPath();ctx.moveTo(0,450);ctx.bezierCurveTo(230,300,750,400,1080,230);ctx.lineTo(1080,1360);ctx.bezierCurveTo(840,1450,200,1280,0,1440);ctx.closePath();ctx.fill();
  add('節點・我的城市小圖鑑',80,150,37);add('日常，',80,318,96,'NodeRounded');add('長出一點新發現。',80,445,72,'NodeRounded');ctx.drawImage(land,40,560,1000,652);ctx.drawImage(friend,650,1020,270,256);
  ctx.drawImage(seal,100,1270,190,190);add('把這一小段，',90,1570,55,'NodeRounded');add('收進自己的城市。',90,1650,55,'NodeRounded');if(shareRoute)add('河岸小書屋・地方閱讀',90,1740,31);
 }else{
  ctx.fillStyle='#FAE4D2';ctx.fillRect(45,45,990,1830);ctx.fillStyle='#FCFAF6';ctx.fillRect(80,84,920,1750);line(ctx,120,250,960,250,'#CDBA9F',3);
  add('來自城市的一封信',125,185,38);ctx.drawImage(seal,800,109,125,125);add('給今天的我：',125,390,68,'NodeRounded');add('謝謝你，多看了城市一眼。',125,492,49,'NodeRounded');
  ctx.drawImage(land,70,555,940,614);ctx.drawImage(friend,635,1080,250,237);for(let y=1360;y<=1670;y+=100)line(ctx,130,y,950,y,'#DDD1BE',2);
  add('不必把每一頁寫滿。',140,1434,46);add('一點小發現，也值得寄給自己。',140,1534,40);if(shareRoute)add('紙巷・河岸小書屋',140,1634,33);add('下次，沿途再見。',140,1750,37,'NodeRounded');
 }
 ctx.fillStyle=secondary;ctx.textAlign='center';ctx.font='26px NodeUI';ctx.fillText('設計示意・非實際探索紀錄',540,1888);phrases.push('設計示意・非實際探索紀錄');
 canvas.dataset.ready='true';canvas.dataset.privacy=JSON.stringify({width:1080,height:1920,containsPrivateOrigin:false,containsDeadline:false,containsLivePosition:false,publicNodeNames:shareRoute,phrases});
}
export async function downloadShare(canvas,direction){if(canvas?.dataset.ready!=='true')throw new Error('分享圖片還在排版，請稍候。');const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('圖片暫時無法輸出，請再試一次。');const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`node-${direction}-design-study.png`;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);return blob.size;}
