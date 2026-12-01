import {resolveCompanion,roleNames} from './companion.js';
import {node,action,field,formFor,photoData} from './ui.js';

export function profileAvatar(profile,describe=false){
    const image=node('img',null,null,'profile-avatar-image');
    const role=resolveCompanion(profile.role,'idle');
    image.src=profile.avatar||role.src;
    image.alt=describe?(profile.avatar?'本機頭像':roleNames[role.role]):'';
    image.dataset.source=profile.avatar?'photo':'role';
    return image;
}

export function avatarSettings(parent,ctx){
    const settings=node('section',null,parent,'node-avatar-settings');
    const current=node('div',null,settings,'node-avatar-current');
    current.append(profileAvatar(ctx.data.profile,true));
    node('p','目前的大頭貼',current);
    node('h3','系統角色',settings);
    const grid=node('div',null,settings,'node-avatar-options');
    for(const [id,name] of Object.entries(roleNames)){
        const button=action(grid,'',()=>ctx.change(draft=>{
            draft.profile.role=id;draft.profile.avatar='';
        },'系統角色已套用'),'node-avatar-option');
        button.setAttribute('aria-pressed',String(!ctx.data.profile.avatar&&ctx.data.profile.role===id));
        button.append(profileAvatar({role:id,avatar:''}));
        node('span',name,button);
    }
    node('h3','上傳自己的照片',settings);
    const {form,finish}=formFor(settings,'儲存照片',async values=>{
        const photo=await photoData(values.get('avatar'));
        if(!photo)throw new Error('請先選擇一張照片');
        ctx.change(draft=>{draft.profile.avatar=photo;},'大頭貼已更新');
    });
    field(form,'選擇大頭貼照片','avatar',{type:'file',required:true});
    finish();
    node('p','照片以圓形置中顯示，保存在這台裝置。',settings,'node-note');
}
