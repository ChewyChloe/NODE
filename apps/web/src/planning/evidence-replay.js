const kinds=new Set(['delay','cancel','miss','offline','stale','closure','online']);

export function replayTraffic(snapshot,events=[]){
    if(!Number.isFinite(snapshot?.asOf)||!Array.isArray(snapshot.edges)||!Array.isArray(snapshot.places)||
        events.some(item=>!kinds.has(item.type)||!Number.isFinite(item.at)||item.at<snapshot.asOf))
        throw new TypeError('無法回放這組交通資料');
    const timeline=[...events].sort((a,b)=>a.at-b.at);
    let time=snapshot.asOf, playing=false;
    return {
        pause(){playing=false;},
        resume(){playing=true;},
        tick(ms){if(playing&&Number.isFinite(ms)&&ms>=0)time+=ms;return this.current();},
        next(){time=timeline.find(event=>event.at>time)?.at??time;return this.current();},
        current(){
            const evidence=structuredClone(snapshot);
            evidence.archive=true;
            let online=true;
            const applied=timeline.filter(item=>item.at<=time);
            for(const item of applied){
                if(item.type==='offline'||item.type==='online')online=item.type==='online';
                if(item.type==='stale')evidence.validUntil=Math.min(evidence.validUntil,item.at);
                if(item.type==='closure')evidence.places=evidence.places.filter(place=>place.id!==item.id);
                for(const edge of evidence.edges){
                    if(!item.id||edge.id!==item.id||edge.mode==='walk')continue;
                    if(item.type==='cancel'||item.type==='miss')edge.status='cancelled';
                    if(item.type==='delay'&&Number.isFinite(item.minutes)&&item.minutes>0&&item.minutes<=180){
                        edge.depart+=item.minutes*60000;edge.arrive+=item.minutes*60000;edge.status='delayed';
                    }
                }
            }
            evidence.guardianEvents=applied.filter(item=>!['online','offline','stale'].includes(item.type));
            return {kind:'ARCHIVE',now:time,playing,online,evidence,simulated:applied.length>0};
        }
    };
}
