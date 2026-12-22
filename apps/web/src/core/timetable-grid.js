// Finds the ruled grid of a timetable picture and turns recognised cells into the lines that
// 課表匯入 already understands. Pure functions: the picture and the text engine stay in ocr.js.

const STEP=4,CONTRAST=12;

/** Positions of ruled lines along one axis. at(line,along) returns a grey value. */
function ruled(length,across,at,share){
    const lines=[];
    let run=null;
    for(let line=STEP;line<length-STEP;line++){
        let hits=0;
        for(let along=0;along<across;along+=2){
            const here=at(line,along),before=at(line-STEP,along)-here,after=at(line+STEP,along)-here;
            if((before>CONTRAST&&after>CONTRAST)||(before<-CONTRAST&&after<-CONTRAST))hits++;
        }
        if(hits/(across/2)>=share){
            if(run&&line-run.end<=STEP)run.end=line;
            else lines.push(run={start:line,end:line});
        }else if(run&&line-run.end>STEP)run=null;
    }
    return lines.map(row=>Math.round((row.start+row.end)/2));
}

/** {columns, rows, cells:[{column,row,lastRow}]} or null when the picture has no regular grid. */
export function findGrid(grey,width,height){
    const edge=(lines,limit)=>{
        const all=[...lines];
        if(!all.length||all[0]>limit*.04)all.unshift(0);
        if(limit-all.at(-1)>limit*.04)all.push(limit-1);
        return all.filter((value,index)=>!index||value-all[index-1]>=14);
    };
    const xs=edge(ruled(width,height,(x,y)=>grey[y*width+x],.45),width);
    const ys=edge(ruled(height,width,(y,x)=>grey[y*width+x],.25),height);
    if(xs.length<5||ys.length<4||xs.length>12||ys.length>32)return null;
    // A course spanning several periods has no line crossing its column.
    const divided=(column,row)=>{
        const from=xs[column]+Math.round((xs[column+1]-xs[column])*.15),to=xs[column+1]-Math.round((xs[column+1]-xs[column])*.15);
        let hits=0;
        for(let x=from;x<to;x++){
            for(let y=ys[row]-3;y<=ys[row]+3;y++){
                if(y<STEP||y>=height-STEP)continue;
                const here=grey[y*width+x],before=grey[(y-STEP)*width+x]-here,after=grey[(y+STEP)*width+x]-here;
                if((before>CONTRAST&&after>CONTRAST)||(before<-CONTRAST&&after<-CONTRAST)){hits++;break;}
            }
        }
        return hits/(to-from)>=.6;
    };
    const cells=[];
    for(let column=0;column<xs.length-1;column++){
        for(let row=0;row<ys.length-1;row++){
            let lastRow=row;
            while(lastRow<ys.length-2&&!divided(column,lastRow+1))lastRow++;
            cells.push({column,row,lastRow});
            row=lastRow;
        }
    }
    return {columns:xs,rows:ys,cells};
}

/** Tesseract separates Chinese characters with spaces. */
export const tidyText=text=>String(text??'').replace(/(?<=[\p{Script=Han}，。：、（）])[ \t]+(?=[\p{Script=Han}，。：、（）])/gu,'')
    .split(/\r?\n/).map(line=>line.trim()).filter(Boolean).join('\n');

const DAYS='一二三四五六日';
const dayOf=text=>{
    const match=/^(?:星期|週|周|禮拜)?([一二三四五六日天])$/.exec(text.replace(/[\s()（）]/g,''));
    return match?DAYS.indexOf(match[1]==='天'?'日':match[1]):-1;
};
const pad=value=>value.padStart(2,'0');
function labelOf(text){
    const clocks=[...text.matchAll(/(\d{1,2})\s*[:：.]\s*(\d{2})/g)].map(m=>pad(m[1])+':'+m[2]);
    if(clocks.length>=2)return {clock:[clocks[0],clocks[1]]};
    const period=/^(?:第\s*)?([0-9]{1,2}|[A-Z])(?:\s*節)?$/m.exec(text.trim());
    return period?{period:period[1]}:null;
}
// The first letter of a room code is often misread as a digit, so digits are allowed there too.
const ROOM=/^[A-Za-z0-9]{1,4}[-－]?[A-Z]?\d{2,4}$|教室|實驗室|館|廳|場$/;

/** cells: [{column,row,lastRow,text}] → {lines, unread, assumedDays}; every line still needs a person's check. */
export function timetableLines(cells){
    const header=[...new Set(cells.map(cell=>cell.row))].sort((a,b)=>a-b).slice(0,3).map(row=>{
        const votes=cells.filter(cell=>cell.row===row).map(cell=>({column:cell.column,day:dayOf(cell.text)})).filter(cell=>cell.day>=0);
        return {row,votes};
    }).sort((a,b)=>b.votes.length-a.votes.length)[0];
    const lastColumn=Math.max(...cells.map(cell=>cell.column));
    let offset,assumedDays=false;
    const offsets=(header?.votes??[]).map(vote=>vote.day-vote.column);
    const best=offsets.sort((a,b)=>offsets.filter(x=>x===b).length-offsets.filter(x=>x===a).length)[0];
    if(best!==undefined&&offsets.filter(x=>x===best).length>=2)offset=best;
    else if(lastColumn>=5&&lastColumn<=7){offset=-1;assumedDays=true;}
    else return {lines:[],unread:0,assumedDays:false};
    const firstDay=-offset,headerRow=header?.votes.length?header.row:0;
    const labels=new Map();
    for(const cell of cells.filter(row=>row.column<firstDay&&row.row>headerRow)){
        const label=labelOf(cell.text);
        if(label)for(let row=cell.row;row<=cell.lastRow;row++)labels.set(row,{...labels.get(row),...label});
    }
    const found=[];
    let unread=0;
    for(const cell of cells.filter(row=>row.column>=firstDay&&row.row>headerRow&&row.text)){
        const day=cell.column+offset;
        if(day>6)continue;
        const first=labels.get(cell.row),last=labels.get(cell.lastRow);
        const parts=cell.text.replaceAll('|',' ').replaceAll('｜',' ').split('\n');
        const room=parts.slice(1).find(part=>ROOM.test(part.replace(/\s/g,'')))?.replace(/\s/g,'')??'';
        const slot=first?.clock&&last?.clock?{clock:[first.clock[0],last.clock[1]]}:
            first?.period&&last?.period?{from:first.period,to:last.period}:null;
        if(!slot||!/[\p{L}\p{N}]{2}/u.test(parts[0])){unread++;continue;}
        const previous=found.findLast(row=>row.day===day);
        if(previous&&previous.lastRow===cell.row-1&&previous.title===parts[0]&&Boolean(previous.slot.clock)===Boolean(slot.clock)){
            previous.lastRow=cell.lastRow;
            if(slot.clock)previous.slot.clock[1]=slot.clock[1];else previous.slot.to=slot.to;
            previous.room||=room;
        }else found.push({day,title:parts[0],room,slot,lastRow:cell.lastRow});
    }
    found.sort((a,b)=>a.day-b.day);
    return {unread,assumedDays,lines:found.map(row=>'週'+DAYS[row.day]+' '+
        (row.slot.clock?row.slot.clock.join('-'):row.slot.from===row.slot.to?row.slot.from:row.slot.from+'-'+row.slot.to)+' '+
        row.title+(row.room?'｜'+row.room:''))};
}
