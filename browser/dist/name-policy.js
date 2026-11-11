import {YU_CHARACTERS,XIANG_CHARACTERS} from './name-phonetics.js?v=115';

export const DEFAULT_PLAYER_NAME='A squishy friend';
export const RESERVED_NAME_MESSAGE='This name is reserved. Please choose another name.';
const yu=new Set(YU_CHARACTERS),xiang=new Set(XIANG_CHARACTERS);

// Names containing yu + xiang are reserved across tones, scripts and separators.
// Include every documented reading of polyphonic characters, including surnames.
export function isReservedName(name){
  if(typeof name!=='string')return false;
  let phonetic='';
  for(const ch of name.normalize('NFKD').toLowerCase()){
    if(/[\p{M}\p{Cf}\p{Z}\p{P}\p{S}\p{N}]/u.test(ch))continue;
    phonetic+=yu.has(ch)?'yu':xiang.has(ch)?'xiang':ch;
  }
  return phonetic.includes('yuxiang');
}

export const safePlayerName=(name,fallback=DEFAULT_PLAYER_NAME)=>isReservedName(name)?fallback:name;
