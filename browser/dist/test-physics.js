import {DEFAULT_PHYSICS,normalizePhysics,defaultPhysicsFor} from './physics-settings.js?v=115';

export const TEST_PHYSICS_KEY='squish-pocket-test-physics-v1';
export const PHYSICS_CHANGE_EVENT='squish-test-physics-change';
// Official play always uses the fixed defaults, even if old preferences exist.
export const physicsControlsAllowed=(location=globalThis.location)=>
  ['squish-test.chemisgreat.online','localhost','127.0.0.1','[::1]'].includes(location?.hostname);
export function readTestPhysics(storage,location=globalThis.location){
  if(physicsControlsAllowed(location))try{return normalizePhysics(JSON.parse((storage??globalThis.localStorage).getItem(TEST_PHYSICS_KEY)));}catch{}
  return {...DEFAULT_PHYSICS};
}
export function writeTestPhysics(settings,storage,location=globalThis.location){
  if(!physicsControlsAllowed(location))return false;
  try{(storage??globalThis.localStorage).setItem(TEST_PHYSICS_KEY,JSON.stringify(normalizePhysics(settings)));return true;}catch{return false;}
}
export function resetTestPhysics(bottleId='classic',storage,location=globalThis.location){
  const defaults=defaultPhysicsFor(bottleId);
  writeTestPhysics(defaults,storage,location);
  return defaults;
}
