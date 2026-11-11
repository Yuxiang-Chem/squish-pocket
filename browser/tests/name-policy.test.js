import test from 'node:test';
import assert from 'node:assert/strict';
import {isReservedName,safePlayerName,DEFAULT_PLAYER_NAME} from '../dist/name-policy.js';
import {YU_CHARACTERS,XIANG_CHARACTERS} from '../dist/name-phonetics.js';
import {Achievements,loadProfile} from '../dist/achievements.js';
import {RoomClient} from '../dist/room-client.js';

test('reserved substring covers all tones, scripts, separators and the requested homophones',()=>{
 for(const name of ['yuxiang','superYuXiang88','余项','鱼香','宇翔','宇翔他爹','小宇翔123','余項','魚香','於相','鬱鄉','羽向','雨巷','Yú Xiàng','yǔ-xiāng','ＹＵＸＩＡＮＧ','yu2xiang4','yu\u200bxiang','Yu香','鱼Xiang','宇 翔','yu🎮xiang']){
  assert.equal(isReservedName(name),true,name);assert.equal(safePlayerName(name),DEFAULT_PLAYER_NAME);
 }
 for(const yu of YU_CHARACTERS)for(const xiang of XIANG_CHARACTERS)assert.equal(isReservedName(yu+xiang),true,yu+xiang);
});

test('unrelated names and distinct pinyin remain available',()=>{
 for(const name of ['宇航','余杭','鱼很香','小雨','xiangyu','Yu','Xiang','yuyang','luxiang','Alice','Marie','玩家😀',DEFAULT_PLAYER_NAME,''])assert.equal(isReservedName(name),false,name);
 assert.equal(isReservedName(null),false);assert.equal(safePlayerName('Alice'),'Alice');
});

test('both saved achievement identities reset reserved names while preserving progress',()=>{
 for(const mode of ['two','three']){
  const stored={id:crypto.randomUUID(),token:crypto.randomUUID(),mergeMode:mode,achievementEpoch:mode==='three'?2:1,name:'宇翔',score:mode==='three'?2187:4096,highestTile:mode==='three'?2187:2048,bottles:{classic:{score:mode==='three'?2187:4096,highestTile:mode==='three'?2187:2048}}};
  const key='squish-pocket-achievements-v1'+(mode==='three'?':three':'');
  const loaded=loadProfile({getItem:k=>k===key?JSON.stringify(stored):null},mode);
  assert.equal(loaded.name,DEFAULT_PLAYER_NAME);assert.equal(loaded.id,stored.id);assert.equal(loaded.token,stored.token);assert.equal(loaded.score,stored.score);assert.deepEqual(loaded.bottles,stored.bottles);
 }
});

test('manual rename rejects the reserved name before storage/network; room create and join reject too',async()=>{
 const profile={name:'Alice'},fake={profile,summary:null,onUpdate(){this.updates=(this.updates??0)+1;}};
 assert.equal(await Achievements.prototype.rename.call(fake,'鱼香'),null);
 assert.equal(profile.name,'Alice');assert.match(fake.error,/reserved/);assert.equal(fake.updates,1);
 const room={api(){throw new Error('Must not send a request');}};
 await assert.rejects(RoomClient.prototype.create.call(room,'yuxiang','classic'),/reserved/);
 await assert.rejects(RoomClient.prototype.join.call(room,'余项','ABC234'),/reserved/);
});
