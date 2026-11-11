import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {resetNameStatements} from '../scripts/reset-reserved-names.mjs';

test('existing-name cleanup changes only matched names, preserves progress, and guards concurrent renames',()=>{
 const sql=new DatabaseSync(':memory:'),a=crypto.randomUUID(),b=crypto.randomUUID(),c=crypto.randomUUID();
 sql.exec('CREATE TABLE players(id TEXT PRIMARY KEY,name TEXT,token_hash TEXT,best_score INTEGER,highest_tile INTEGER)');
 const add=sql.prepare('INSERT INTO players VALUES(?,?,?,?,?)');
 add.run(a,'宇翔','secret-a',4096,2048);add.run(b,'Alice','secret-b',512,128);add.run(c,"yu'xiang",'secret-c',800,256);
 const before=sql.prepare('SELECT * FROM players ORDER BY id').all();
 const rows=before.map(row=>({...row,source:'players'})),statements=resetNameStatements(rows);
 assert.equal(statements.length,2);sql.prepare('UPDATE players SET name=? WHERE id=?').run('Changed meanwhile',c);
 for(const statement of statements)sql.exec(statement);
 for(const old of before){
  const row=sql.prepare('SELECT * FROM players WHERE id=?').get(old.id);
  assert.deepEqual({...row,name:old.name},{...old});
 }
 assert.equal(sql.prepare('SELECT name FROM players WHERE id=?').get(a).name,'A squishy friend');
 assert.equal(sql.prepare('SELECT name FROM players WHERE id=?').get(b).name,'Alice');
 assert.equal(sql.prepare('SELECT name FROM players WHERE id=?').get(c).name,'Changed meanwhile');
 assert.throws(()=>resetNameStatements([{id:a,name:'鱼香',source:'world_record'}]),/Invalid reset target/);
});
