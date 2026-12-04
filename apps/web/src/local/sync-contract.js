// Local contract simulator. An eventual server must issue and verify the actor identity.
const types=new Set(['profile','journey','exploration','journal','announcement','group','attachment','memory']);
const publicTypes=new Set(['exploration','announcement','memory']);
function validId(value){return typeof value==='string'&&/^[a-zA-Z0-9:_-]{1,96}$/.test(value);}
function validActor(actor){return validId(actor?.id);}
function composite(type,id){return type+'|'+id;}
export function canReadRecord(actor,row){
    if(!row||row.deleted)return false;
    if(validActor(actor)&&actor.id===row.ownerId)return true;
    if(row.type==='group')return validActor(actor)&&Object.hasOwn(row.members??{},actor.id)&&['reader','editor'].includes(row.members[actor.id]);
    return publicTypes.has(row.type)&&row.visibility==='public'&&row.review==='approved';
}
export function createLocalSyncAdapter(){
    const records=new Map();
    const replies=new Map();
    return {
        read(actor,type,id){
            const row=records.get(composite(type,id));
            return canReadRecord(actor,row)?structuredClone(row):null;
        },
        apply(actor,event){
            if(!validActor(actor)||!event||!validId(event.operationId)||!validId(event.id)||!types.has(event.type)||
                !['upsert','delete'].includes(event.kind)||!Number.isInteger(event.baseVersion)||event.baseVersion<0)
                return {status:'invalid'};
            const key=composite(event.type,event.id),operation=actor.id+'|'+event.operationId;
            const previous=records.get(key);
            const belongs=previous?previous.ownerId===actor.id:event.ownerId===actor.id;
            const collaborator=previous?.type==='group'&&Object.hasOwn(previous.members??{},actor.id)&&previous.members[actor.id]==='editor';
            if(!belongs&&(!collaborator||event.kind==='delete'))return {status:'forbidden'};
            const fingerprint=JSON.stringify(event);
            if(replies.has(operation)){
                const replay=replies.get(operation);
                return replay.fingerprint===fingerprint?{...replay.result,replayed:true}:{status:'invalid'};
            }
            const version=previous?.version??0;
            if(event.baseVersion!==version)return {status:'conflict',version};
            if(previous?.deleted)return {status:'deleted',version};
            const visibility=belongs&&publicTypes.has(event.type)&&event.visibility==='public'?'pending':previous?.visibility??'private';
            const members=event.type==='group'?(belongs?event.members??previous?.members??{}:previous.members):undefined;
            if(members&&Object.entries(members).some(([id,permission])=>!validId(id)||!['reader','editor'].includes(permission)))
                return {status:'invalid'};
            const row={id:event.id,type:event.type,ownerId:previous?.ownerId??actor.id,version:version+1,
                deleted:event.kind==='delete',visibility,review:visibility==='pending'?'pending':null,members,
                payload:event.kind==='delete'?null:structuredClone(event.payload??null)};
            records.set(key,row);
            const result={status:'committed',version:row.version,deleted:row.deleted};
            replies.set(operation,{fingerprint,result});
            return {...result};
        }
    };
}

export function createSyncQueue(initial=[]){
    const queue=structuredClone(initial);
    let draining;
    return {
        enqueue(operation){
            if(!validId(operation?.operationId)||queue.some(item=>item.operationId===operation.operationId))return false;
            queue.push(structuredClone(operation));
            return true;
        },
        exportPending:()=>structuredClone(queue),
        flush(send){
            if(draining)return draining;
            draining=(async()=>{
                let committed=0;
                while(queue.length){
                    const operation=queue[0];
                    let reply;
                    try{reply=await send(structuredClone(operation));}catch{return {status:'retry',committed};}
                    if(reply?.status!=='committed')return {status:reply?.status??'retry',committed};
                    const index=queue.indexOf(operation);
                    if(index>=0)queue.splice(index,1);
                    committed++;
                }
                return {status:'empty',committed};
            })().finally(()=>{draining=null;});
            return draining;
        },
        discard(operationId){
            const index=queue.findIndex(item=>item.operationId===operationId);
            if(index<0)return false;
            queue.splice(index,1);
            return true;
        }
    };
}
