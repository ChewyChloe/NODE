// 日期與時間選擇器：固定繁體中文、24 小時制，不受手機或瀏覽器語言影響。
// 原本的 input 留在表單裡存值（格式不變），畫面改顯示按鈕與面板。
const WEEK='日一二三四五六';
const pad=n=>String(n).padStart(2,'0');
const parse=value=>/^\d{4}-\d{2}-\d{2}/.test(value)?{y:+value.slice(0,4),m:+value.slice(5,7),d:+value.slice(8,10)}:null;
const weekday=({y,m,d})=>new Date(Date.UTC(y,m-1,d)).getUTCDay();
const todayText=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'});

export function pickerText(type,value){
    if(!value)return type==='time'?'選擇時間':'選擇日期';
    if(type==='time')return value;
    const date=parse(value);
    if(!date)return value;
    const year=date.y===+todayText().slice(0,4)?'':date.y+'年';
    return year+date.m+'月'+date.d+'日（'+WEEK[weekday(date)]+'）'+(type==='datetime-local'?' '+value.slice(11,16):'');
}
/** Sunday-first cells for a month; leading blanks are null. */
export function monthCells(y,m){
    const count=new Date(Date.UTC(y,m,0)).getUTCDate();
    return [...Array(weekday({y,m,d:1})).fill(null),...Array.from({length:count},(_,i)=>i+1)];
}
const make=(tag,text,parent,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;parent?.append(el);return el;};
const button=(parent,text,run,cls)=>{const el=make('button',text,parent,cls);el.type='button';el.addEventListener('click',run);return el;};

export function enhancePicker(input,label){
    const type=input.type;
    if(!['date','time','datetime-local'].includes(type)||typeof HTMLDialogElement==='undefined')return input;
    const native=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
    input.classList.add('picker-value');input.tabIndex=-1;input.setAttribute('aria-hidden','true');
    const open=make('button',null,null,'picker-button');open.type='button';open.setAttribute('aria-haspopup','dialog');
    input.after(open);
    const sync=()=>{
        const value=native.get.call(input);
        open.textContent=pickerText(type,value);open.classList.toggle('is-empty',!value);
        open.setAttribute('aria-label',label+'，'+open.textContent);open.disabled=input.disabled;
    };
    Object.defineProperty(input,'value',{configurable:true,get(){return native.get.call(this);},set(next){native.set.call(this,next);sync();}});
    // Native validation lands on the hidden input; move the person to the control they can use.
    input.addEventListener('focus',()=>open.focus());
    const commit=value=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));};
    open.addEventListener('click',event=>{
        event.preventDefault();
        const start=input.value;
        const draft={date:start.slice(0,10)&&type!=='time'?start.slice(0,10):'',time:type==='time'?start:start.slice(11,16)};
        const view=parse(draft.date)??parse(todayText());
        const sheet=make('dialog',null,document.body,'picker-sheet');sheet.setAttribute('aria-label',label);
        const head=make('div',null,sheet,'picker-head');make('strong',label,head);const chosen=make('span',null,head);chosen.setAttribute('role','status');
        const now=()=>type==='time'?draft.time:type==='date'?draft.date:draft.date&&draft.time?draft.date+'T'+draft.time:'';
        const done=()=>{sheet.close();};
        const refresh=()=>{
            chosen.textContent=now()?pickerText(type,now()):'尚未選擇';ok.disabled=!now();
        };
        if(type!=='time'){
            const bar=make('div',null,sheet,'picker-month');
            const move=step=>{const at=new Date(Date.UTC(view.y,view.m-1+step,1));view.y=at.getUTCFullYear();view.m=at.getUTCMonth()+1;draw();};
            button(bar,'‹',()=>move(-1)).setAttribute('aria-label','上個月');
            const title=make('strong',null,bar);title.setAttribute('aria-live','polite');
            button(bar,'›',()=>move(1)).setAttribute('aria-label','下個月');
            const names=make('div',null,sheet,'picker-grid picker-week');names.setAttribute('aria-hidden','true');for(const day of WEEK)make('span',day,names);
            const grid=make('div',null,sheet,'picker-grid');grid.setAttribute('role','group');grid.setAttribute('aria-label','日期');
            const draw=()=>{
                title.textContent=view.y+'年'+view.m+'月';grid.replaceChildren();
                for(const day of monthCells(view.y,view.m)){
                    if(!day){make('span',null,grid);continue;}
                    const value=view.y+'-'+pad(view.m)+'-'+pad(day);
                    const cell=button(grid,String(day),()=>{draft.date=value;for(const el of grid.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===cell));refresh();});
                    cell.setAttribute('aria-pressed',String(value===draft.date));
                    cell.setAttribute('aria-label',view.m+'月'+day+'日 星期'+WEEK[weekday({y:view.y,m:view.m,d:day})]+(value===todayText()?' 今天':''));
                    if(value===todayText())cell.classList.add('is-today');
                }
            };
            queueMicrotask(draw);
        }
        if(type!=='date'){
            const time=make('div',null,sheet,'picker-time');
            const [hour,minute]=draft.time?draft.time.split(':'):['',''];
            const pick={hour,minute};
            const column=(name,key,values)=>{
                const box=make('div',null,time);make('b',name,box);
                const list=make('div',null,box,'picker-column');list.setAttribute('role','group');list.setAttribute('aria-label',name);
                for(const value of values){
                    const cell=button(list,value,()=>{
                        pick[key]=value;if(key==='hour'&&!pick.minute)pick.minute='00';
                        for(const [k,el] of Object.entries(lists))for(const item of el.querySelectorAll('button'))item.setAttribute('aria-pressed',String(item.textContent===pick[k]));
                        draft.time=pick.hour&&pick.minute?pick.hour+':'+pick.minute:'';refresh();
                    });
                    cell.setAttribute('aria-pressed',String(value===pick[key]));cell.setAttribute('aria-label',value+' '+name);
                }
                return list;
            };
            const minutes=[...new Set([...Array.from({length:12},(_,i)=>pad(i*5)),...(minute?[minute]:[])])].sort();
            const lists={hour:column('時','hour',Array.from({length:24},(_,i)=>pad(i))),minute:column('分','minute',minutes)};
            requestAnimationFrame(()=>{for(const list of Object.values(lists)){const on=list.querySelector('[aria-pressed=true]')??list.children[8];if(on)list.scrollTop=on.offsetTop-list.offsetTop-60;}});
        }
        const foot=make('div',null,sheet,'picker-foot');
        if(!input.required&&start)button(foot,'清除',()=>{commit('');done();},'node-text');
        button(foot,'取消',done,'node-text');
        const ok=button(foot,'完成',()=>{commit(now());done();},'node-action');
        sheet.addEventListener('close',()=>{sheet.remove();open.focus({preventScroll:true});},{once:true});
        sheet.addEventListener('click',e=>{if(e.target===sheet)done();});
        refresh();sheet.showModal();
    });
    sync();
    return input;
}
