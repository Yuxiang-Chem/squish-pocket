import {FLASK_RECORD_EPOCH} from './record-epoch.js?v=115';
import {validValue} from './merge-rules.js?v=115';

export const flaskRevision=profile=>Number.isSafeInteger(profile?.flaskCorrectionRevision)&&profile.flaskCorrectionRevision>0?profile.flaskCorrectionRevision:0;
export const flaskRoundEligible=(profile,engine)=>engine.bottleId!=='lab-flask'||(engine.mergeMode??'two')!=='two'||(engine.flaskCorrectionRevision??0)===flaskRevision(profile);
// Call only when creating a round. Restored rounds keep the revision they began with.
export function stampFlaskRound(profile,engine){
  if(engine.bottleId==='lab-flask'&&(engine.mergeMode??'two')==='two')engine.flaskCorrectionRevision=flaskRevision(profile);
}
export const FLASK_CORRECTION_NOTICE='Three-neck record corrected. Start a fresh round to set a new record.';
export function applyFlaskCorrection(profile,board){
  const revision=board?.correctionRevision,record=board?.recordPersonal;
  if((profile.mergeMode??'two')!=='two'||!Number.isSafeInteger(revision)||revision<=flaskRevision(profile)||
      !Number.isSafeInteger(record?.score)||record.score<0||!validValue(record.highestTile,'two'))return false;
  profile.flaskCorrectionRevision=revision;
  profile.flaskRecord={epoch:FLASK_RECORD_EPOCH,revision,score:record.score,highestTile:record.highestTile};
  profile.bottles??={};
  profile.bottles['lab-flask']={score:record.score,highestTile:Math.max(profile.bottles['lab-flask']?.highestTile??2,record.highestTile)};
  profile.recordCelebrations??={};
  if(profile.recordCelebrations['lab-flask']>record.score)profile.recordCelebrations['lab-flask']=record.score;
  return true;
}
