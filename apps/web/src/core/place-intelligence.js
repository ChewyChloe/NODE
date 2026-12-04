const stop=/臨時公休|暫停營業|店休|取消|延期|改期/;
const resume=/照常營業|恢復營業|照常舉行|恢復舉辦/;
const restricted=/額滿|限報名|須預約|需預約/;
// A reviewed private notice can restrict suggestions, but cannot attest to today's opening.
export function advisoryFor(rows,{id,kind='place',day}){
    const matching=rows.filter(row=>row.targetId===id&&(row.targetKind??'place')===kind);
    const current=matching.filter(row=>row.confirmed&&row.source&&row.date<=day&&
        row.appliesFrom&&row.appliesThrough&&row.appliesFrom<=day&&row.appliesThrough>=day);
    const applicable=current.filter(row=>!current.some(next=>next.source===row.source&&next.date>row.date&&
        next.appliesFrom===row.appliesFrom&&next.appliesThrough===row.appliesThrough&&
        (stop.test(next.text)||resume.test(next.text)||restricted.test(next.text))));
    const negatives=applicable.filter(row=>stop.test(row.text));
    const positives=applicable.filter(row=>resume.test(row.text));
    const conflicts=negatives.length&&positives.length;
    const limited=applicable.filter(row=>restricted.test(row.text));
    if(conflicts)return {status:'conflict',blocks:true,records:[...new Set([...negatives,...positives])]};
    if(negatives.length)return {status:'hold',blocks:true,records:negatives};
    if(limited.length)return {status:'restricted',blocks:true,records:limited};
    const stale=matching.some(row=>row.appliesThrough&&row.appliesThrough<day);
    return {status:stale?'expired':'unknown',blocks:false,records:[]};
}
export const advisoryCopy={
    hold:'本機已核對異動公告，暫停推薦；原開放資訊仍供參考。',
    conflict:'同一地點與日期的公告互相矛盾，暫停推薦。',
    restricted:'公告提及額滿或預約限制，暫停推薦，請自行核對。',
    expired:'先前公告已過適用期間，當日狀態仍待確認。',
    unknown:'尚無足以判定當日狀態的公告。'
};
