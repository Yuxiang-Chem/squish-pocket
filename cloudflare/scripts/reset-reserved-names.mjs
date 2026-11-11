import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {isReservedName,DEFAULT_PLAYER_NAME} from '../../browser/dist/name-policy.js';

const tables=['players','three_v2_players','three_players','player_scores'];
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
export function resetNameStatements(rows){
 return rows.filter(row=>isReservedName(row.name)).map(row=>{
  if(!tables.includes(row.source)||!/^[0-9a-f-]{36}$/i.test(row.id))throw new Error('Invalid reset target');
  return 'UPDATE "'+row.source+'" SET name='+quote(DEFAULT_PLAYER_NAME)+' WHERE id='+quote(row.id)+' AND name='+quote(row.name)+(row.source==='player_scores'?' AND bottle='+quote(row.bottle):'')+';';
 });
}
function main(){
 const target=process.argv[2],apply=process.argv.includes('--apply');
 if(!['test','production'].includes(target))throw new Error('Choose test or production; --apply performs the guarded name-only reset.');
 const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..'),worker=resolve(root,'cloudflare');
 const config=target==='test'?'wrangler.test.jsonc':'wrangler.jsonc';
 const out=resolve(root,'.releases/reserved-name-policy-2026-11-05');mkdirSync(out,{recursive:true,mode:0o700});
 function query(sql){
  const result=spawnSync(process.execPath,[resolve(worker,'node_modules/wrangler/bin/wrangler.js'),'d1','execute','ACHIEVEMENTS','--remote','--config',config,'--command',sql,'--json'],{cwd:worker,encoding:'utf8',env:process.env});
  if(result.status!==0)throw new Error(result.stderr||'D1 operation failed');
  const parsed=JSON.parse(result.stdout);if(parsed.some(r=>!r.success))throw new Error('D1 returned an unsuccessful result');
  return parsed.flatMap(r=>r.results??[]);
 }
 const select=tables.map(table=>"SELECT '"+table+"' AS source,id,name,best_score,highest_tile,best_at,created_at,"+(table==='player_scores'?'bottle':'NULL AS bottle')+' FROM "'+table+'"').join(' UNION ALL ')+' ORDER BY source,id,bottle';
 const before=query(select),statements=resetNameStatements(before);
 writeFileSync(resolve(out,target+'-reset-before.json'),JSON.stringify(before,null,2)+'\n',{mode:0o600});
 writeFileSync(resolve(out,target+'-reset.sql'),statements.join('\n')+'\n',{mode:0o600});
 if(apply&&statements.length)query(statements.join('\n'));
 const after=apply?query(select):before;
 if(apply){
  const key=row=>row.source+':'+row.id+':'+(row.bottle??'');
  const afterMap=new Map(after.map(row=>[key(row),row]));
  for(const old of before){
   const row=afterMap.get(key(old));
   if(!row||row.created_at!==old.created_at||row.best_score<old.best_score||row.highest_tile<old.highest_tile)throw new Error('Player progress audit failed');
   if(isReservedName(old.name)&&row.name!==DEFAULT_PLAYER_NAME)throw new Error('A matching name changed concurrently; inspect the saved audit before retrying');
  }
  writeFileSync(resolve(out,target+'-reset-after.json'),JSON.stringify(after,null,2)+'\n',{mode:0o600});
 }
 const report={target,applied:apply,scanned:before.length,matched:statements.length,remaining:after.filter(r=>isReservedName(r.name)).length,nameOnlyUpdates:true,progressPreserved:apply};
 writeFileSync(resolve(out,target+'-reset-report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)try{main();}catch(error){console.error(error.message);process.exitCode=1;}
