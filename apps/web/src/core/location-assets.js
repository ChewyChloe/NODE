const contexts=['home','map','explore','passport','planning','window','time_machine','mini_city','tasks','share'];

export function canUseArtwork(asset,preview=false) {
    return asset.processing==='EXTRACTED' &&
        (asset.visualReview==='APPROVED'||(preview&&asset.visualReview==='NOT_REVIEWED'));
}

export function createLocationAssetRegistry(manifest,{preview=false}={}) {
    const entries=manifest.assets;
    const usable=asset=>canUseArtwork(asset,preview);
    function resolve({assetId,stationId,placeId,placeType,context}={}) {
        if(context&&!contexts.includes(context))return null;
        const available=entries.filter(asset=>usable(asset)&&(!context||asset.uses.includes(context)));
        return (assetId&&available.find(asset=>asset.id===assetId))
            || (placeId&&available.find(asset=>asset.placeIds.includes(placeId)))
            || (stationId&&available.find(asset=>asset.stationIds.includes(stationId)))
            || (placeType&&available.find(asset=>asset.identity==='generic'&&asset.placeTypes.includes(placeType)))
            || null;
    }
    return {entries,resolve};
}
