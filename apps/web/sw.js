// Bump the cache version when changing the precached application shell.
const VERSION="node-shell-20261201-7";
const SHELL=[
  "index.html",
  "manifest.webmanifest",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/yingge-station.png",
  "assets/characters/green_explorer/exploring.png",
  "local.css",
  "state-panel.css",
  "tokens.css",
  "styles.css",
  "planning.css",
  "core.css",
  "scene.css",
  "companion.css",
  "src/app.js",
  "src/art.js",
  "src/components.js",
  "src/core/activity-radar.js",
  "src/core/artwork.js",
  "src/core/badge-rules.js",
  "src/core/badge-view.js",
  "src/core/calendar-import.js",
  "src/core/calendar-view.js",
  "src/core/camera.js",
  "src/core/exploration-profile.js",
  "src/core/group-plan.js",
  "src/core/heritage.js",
  "src/core/lens.js",
  "src/core/location-assets.js",
  "src/core/pwa.js",
  "src/core/recommendation-view.js",
  "src/core/recommendation.js",
  "src/core/reminders.js",
  "src/core/scenes.js",
  "src/core/share-test-renderer.js",
  "src/core/state-panel.js",
  "src/core/tools.js",
  "src/core/window-scene.js",
  "src/explore.js",
  "src/fixtures.js",
  "src/home.js",
  "src/icons.js",
  "src/local/avatar.js",
  "src/local/companion-view.js",
  "src/local/companion.js",
  "src/local/discover.js",
  "src/local/domain.js",
  "src/local/personal.js",
  "src/local/session.js",
  "src/local/share.js",
  "src/local/sources.js",
  "src/local/store.js",
  "src/local/ui.js",
  "src/map.js",
  "src/model.js",
  "src/passport.js",
  "src/planning/engine.js",
  "src/planning/presentation.js",
  "src/planning/scenario.js",
  "src/planning/session.js",
  "src/profile.js",
  "src/repository.js",
  "assets/badge-0.png",
  "assets/badge-1.png",
  "assets/badge-2.png",
  "assets/buddy.png",
  "assets/exhibit.png",
  "assets/market.png",
  "assets/mission-friend.png",
  "assets/passport-book.png",
  "assets/plan-hills-route.png",
  "assets/plan-hills-settings.png",
  "assets/plan-icon-arrive.png",
  "assets/plan-icon-buffer.png",
  "assets/plan-icon-bus.png",
  "assets/plan-icon-corridor.png",
  "assets/plan-icon-demo.png",
  "assets/plan-icon-depart.png",
  "assets/plan-icon-destination.png",
  "assets/plan-icon-mode.png",
  "assets/plan-icon-origin.png",
  "assets/plan-icon-preference.png",
  "assets/plan-icon-preferredPlace.png",
  "assets/plan-icon-rail.png",
  "assets/plan-icon-visit.png",
  "assets/plan-icon-walk.png",
  "assets/plan-leg-visit-art.png",
  "assets/plan-rain-buddy.png",
  "assets/plan-route-art.png",
  "assets/plan-settings-art.png",
  "assets/pottery-explore.png",
  "assets/pottery-home.png",
  "assets/pottery-transparent.png",
  "assets/river.png",
  "assets/stamp-0.png",
  "assets/stamp-1.png",
  "assets/stamp-2.png",
  "assets/station-pottery.png",
  "assets/town.png",
  "assets/node-rounded.woff",
  "assets/characters/blue_mapper/idle.png",
  "assets/characters/green_explorer/idle.png",
  "assets/characters/mint_flag_guide/idle.png",
  "assets/characters/orange_observer/idle.png",
  "assets/characters/pink_traveler/idle.png",
  "assets/characters/purple_photographer/idle.png",
  "assets/characters/yellow_cloud/idle.png",
  "assets/characters/yellow_star_companion/idle.png",
  "src/core/local-places.js",
  "src/core/guide-content.js",
  "src/core/place-map.js",
  "src/core/exploration-stats.js",
  "assets/data/local-places.json"
];

const scope=new URL(self.registration.scope);
const appPaths=new Set(SHELL.map(path=>new URL(path,scope).pathname));
self.addEventListener('install',event=>event.waitUntil(caches.open(VERSION).then(cache=>
    cache.addAll(SHELL.map(path=>new Request(new URL(path,scope),{cache:'reload'})))
)));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith('node-shell-')&&key!==VERSION)await caches.delete(key);
    await self.clients.claim();
})()));
self.addEventListener('message',event=>{
    if(event.data==='NODE_UPDATE')event.waitUntil(self.skipWaiting());
});
self.addEventListener('fetch',event=>{
    const {request}=event;
    const url=new URL(request.url);
    if(request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
    if(request.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===new URL('index.html',scope).pathname)){
        event.respondWith((async()=>{
            try{
                const response=await fetch(request);
                if(response.ok)return response;
            }catch{}
            return (await caches.open(VERSION)).match(new URL('index.html',scope));
        })());
    }else if(appPaths.has(url.pathname)){
        event.respondWith(caches.open(VERSION).then(async cache=>await cache.match(request,{ignoreSearch:true})??fetch(request)));
    }
});
