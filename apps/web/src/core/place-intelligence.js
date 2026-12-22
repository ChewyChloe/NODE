const stop=/臨時公休|暫停營業|店休|取消|延期|改期/;
const resume=/照常營業|恢復營業|照常舉行|恢復舉辦/;
const restricted=/額滿|限報名|須預約|需預約/;
// 回報公休: the person saw the notice themselves, so there is no web source to link.
export const REPORT_TYPE='現場回報';
// A report states its status on the first line; the copied wording below it is kept for reading only.
const said=row=>row.type===REPORT_TYPE?row.text.split('\n')[0]:row.text;
// A reviewed private notice can restrict suggestions, but cannot attest to today's opening.
export function advisoryFor(rows,{id,kind='place',day}){
    const matching=rows.filter(row=>row.targetId===id&&(row.targetKind??'place')===kind);
    const current=matching.filter(row=>row.confirmed&&(row.source||row.type===REPORT_TYPE)&&row.date<=day&&
        row.appliesFrom&&row.appliesThrough&&row.appliesFrom<=day&&row.appliesThrough>=day);
    const applicable=current.filter(row=>!current.some(next=>next.source===row.source&&next.date>row.date&&
        next.appliesFrom===row.appliesFrom&&next.appliesThrough===row.appliesThrough&&
        (stop.test(said(next))||resume.test(said(next))||restricted.test(said(next)))));
    const negatives=applicable.filter(row=>stop.test(said(row)));
    const positives=applicable.filter(row=>resume.test(said(row)));
    const conflicts=negatives.length&&positives.length;
    const limited=applicable.filter(row=>restricted.test(said(row)));
    if(conflicts)return {status:'conflict',blocks:true,records:[...new Set([...negatives,...positives])]};
    if(negatives.length)return {status:'hold',blocks:true,records:negatives};
    if(limited.length)return {status:'restricted',blocks:true,records:limited};
    const stale=matching.some(row=>row.appliesThrough&&row.appliesThrough<day);
    return {status:stale?'expired':'unknown',blocks:false,records:[]};
}
export const advisoryCopy={
    hold:'今天有公休或異動，暫停推薦',
    conflict:'同地點同日的公告互相矛盾，暫停推薦',
    restricted:'公告提及額滿或預約限制，暫停推薦，請自行核對',
    expired:'先前公告已過期，當日狀態待確認',
    unknown:'尚無公告可判定當日狀態'
};
