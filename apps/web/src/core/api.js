export function nodeApi(path,options){
    return globalThis.window?.nodeNative?.api?.(path,options)??fetch(path,options);
}
