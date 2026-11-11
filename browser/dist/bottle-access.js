import {BOTTLES,isBottleId} from './bottles.js?v=115';
import {ruleFor,validValue} from './merge-rules.js?v=115';

// Follow the displayed bottle order. Each completed bottle unlocks only the
// next one; a record in a later bottle cannot skip an unfinished earlier step.
export const BOTTLE_UNLOCK_ORDER=Object.freeze(Object.keys(BOTTLES));
// Test players can try every vessel without changing their milestone records.
export const testBottlesUnlocked=(location=globalThis.location)=>location?.hostname==='squish-test.chemisgreat.online';
function completedBottle(id,profile,rule){
  const highest=profile?.bottles?.[id]?.highestTile;
  return (profile?.mergeMode??'two')===rule.id&&validValue(highest,rule.id)&&highest>=rule.milestone;
}
export function canChooseBottle(id, profile, mode=profile?.mergeMode??'two',location=globalThis.location) {
  if(!isBottleId(id))return false;
  if(testBottlesUnlocked(location))return true;
  const rule=ruleFor(mode);
  return BOTTLE_UNLOCK_ORDER.slice(0,BOTTLE_UNLOCK_ORDER.indexOf(id)).every(previous=>completedBottle(previous,profile,rule));
}

export function nextBottleUnlock(profile,mode=profile?.mergeMode??'two',location=globalThis.location){
  if(testBottlesUnlocked(location))return null;
  const rule=ruleFor(mode);
  for(let i=0;i<BOTTLE_UNLOCK_ORDER.length-1;i++){
    if(!completedBottle(BOTTLE_UNLOCK_ORDER[i],profile,rule))return {from:BOTTLE_UNLOCK_ORDER[i],to:BOTTLE_UNLOCK_ORDER[i+1],value:rule.milestone};
  }
  return null;
}

export const bottleUnlockMessage=mode=>`Merge ${ruleFor(mode).milestone} in each bottle to unlock the next one.`;
