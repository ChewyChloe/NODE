/** Synthetic schedule for automated validation and explicitly selected demonstration. */
export function sampleScenario(day) {
    const at = hhmm => Date.parse(`${day}T${hhmm}:00+08:00`);
    const leg = (from,to,mode,depart,arrive,id) =>
        ({from,to,mode,depart:at(depart),arrive:at(arrive),id,status:'on-time'});
    return {
        source:'fixture',complete:true,asOf:at('09:55'),validUntil:at('14:00'),rain:'dry',
        edges:[
            leg('taipei','yingge','rail','10:12','10:42','demo-rail-1'),
            leg('yingge','zhongli','rail','10:44','11:04','demo-rail-1'),
            leg('yingge','zhongli','rail','11:36','11:56','demo-rail-2'),
            leg('yingge','zhongli','rail','12:15','12:35','demo-rail-3'),
            leg('yingge','zhongli','rail','12:45','13:05','demo-rail-4'),
            leg('zhongli','ncu','bus','11:13','11:35','demo-bus-1'),
            leg('zhongli','ncu','bus','12:06','12:28','demo-bus-2'),
            leg('zhongli','ncu','bus','12:41','12:54','demo-bus-3'),
            leg('zhongli','ncu','bus','13:14','13:38','demo-bus-4'),
            {from:'yingge',to:'ceramics',mode:'walk',seconds:480},
            {from:'ceramics',to:'yingge',mode:'walk',seconds:480}
        ],
        places:[{id:'ceramics',station:'yingge',title:'陶瓷博物館（示意）',
            openState:'confirmed',open:at('09:30'),close:at('17:00'),outdoor:false,
            minimumSeconds:900,desiredSeconds:2700,tags:['文化']}]
    };
}
