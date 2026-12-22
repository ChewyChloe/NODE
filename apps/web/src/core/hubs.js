/**
 * The whole app on one card: five areas, and under each at most one row of switches.
 * Every old address still opens; it lands on the screen that now holds its content.
 */
export const HUBS=[
    {id:'map',main:'map',tabs:[['map','地圖'],['local-favorites','收藏']]},
    {id:'explore',main:'explore',tabs:[['explore','精選'],['local-activities','活動'],['core-recommend','推薦','trip']]},
    {id:'passport',main:'passport',tabs:[['passport','護照'],['local-passport','印章'],['local-tasks','任務'],['local-history','紀錄'],['core-city','小城市']]},
    {id:'user',main:'user',tabs:[['user','我的'],['local-settings','設定'],['local-account','帳號'],['local-backup','資料']]},
    {id:'trip',title:'行程',owner:'home',tabs:[['plan','排行程'],['core-journeys','我的行程'],['local-calendar','行事曆'],['local-commute','通勤提醒']]},
    {id:'route',title:'路線',owner:'home',tabs:[],steps:['core-lens','core-lens-route','core-lens-active','plan-results','plan-station','plan-place','plan-route','plan-active','plan-replan']},
    {id:'story',title:'故事',owner:'explore',tabs:[['local-culture','地方故事'],['local-time','時光機'],['core-window','車窗導覽']]},
    {id:'together',title:'共遊',owner:'explore',tabs:[['core-group','朋友同行'],['local-community','順路公益']]},
    {id:'journal',title:'日誌',owner:'passport',tabs:[['local-journal','日誌'],['local-memory','留言牆']]},
    {id:'share',title:'分享',owner:'passport',tabs:[['local-story','探索卡'],['local-share','紀念卡'],['core-camera','相機']]}
];
/** A switch with a third entry is offered only when it has something to show: 'trip' needs a computed trip. */
export const tabOffered=(tab,current)=>!tab[2]||tab[0]===current||(tab[2]==='trip'&&Boolean(globalThis.nodePlanningContext));
/** Old pages whose content now lives inside another screen. */
export const MOVED={'core-local-places':'map','core-reminders':'local-commute','core-stats':'local-history','local-avatar':'local-settings',
    'local-companion':'local-settings','core-install':'local-backup','core-welcome':'local-commute','core-atlas':'local-history','local-checkin':'passport'};
/** A step that belongs to one switch: it keeps that switch lit and goes back to it. */
export const STEP_OF={'local-calendar-import':'local-calendar','core-group-local':'core-group','local-community-detail':'local-community',
    'local-announcement':'local-activities','local-privacy':'user','core-gaps':'local-backup','core-companion':'user','core-demo':'home'};

export const resolveRoute=route=>MOVED[route]??route;

/** Where a route sits: its hub, the switch it lights, and whether it is a step under that switch. */
export function hubOf(route){
    const tab=STEP_OF[route]??route;
    const hub=HUBS.find(row=>row.tabs.some(([key])=>key===tab)||row.steps?.includes(tab));
    return hub?{hub,tab,step:tab!==route}:null;
}
/** The bottom-bar area a route belongs to. */
export function areaOf(route){
    const at=hubOf(resolveRoute(route));
    if(at)return at.hub.main??at.hub.owner;
    return STEP_OF[route]??'home';
}
/** Every screen a person can name: five areas plus the second-level screens. */
export const SCREENS=[['home','今天'],...HUBS.map(hub=>[hub.main??hub.tabs[0]?.[0]??hub.steps[0],hub.title??hub.tabs[0][1]]),['local-privacy','隱私條款']];
