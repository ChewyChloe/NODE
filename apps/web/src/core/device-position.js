export function readDevicePosition(success,failure,options){
    if(!window.nodeNative?.location){
        navigator.geolocation.getCurrentPosition(success,failure,options);
        return;
    }
    window.nodeNative.location(options).then(success,error=>{
        const code=error.code==='OS-PLUG-GLOC-0003'?1:error.code==='OS-PLUG-GLOC-0010'?3:2;
        failure({code,message:error.message});
    });
}
