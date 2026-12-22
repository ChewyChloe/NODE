export function nodeApi(path,options){
    return globalThis.window?.nodeNative?.api?.(path,options)??fetch(path,options);
}

const clockSkew=120000;
/**
 * Phones often run a few seconds behind the server, which made fresh evidence look like it came from the
 * future. Stamps up to two minutes ahead count as "now"; anything further ahead stays rejected.
 */
export function settleClock(body,now=Date.now()){
    for(const [part,key] of [[body?.planning,'asOf'],[body?.weather,'retrievedAt']])
        if(part?.[key]>now&&part[key]-now<=clockSkew)part[key]=now;
    return body;
}
