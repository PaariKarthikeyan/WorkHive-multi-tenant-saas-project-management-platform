const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('installer loads both creation routines and all triggers last',async()=>{
  const fs=require('node:fs');
  const dir=__dirname+'/../../database';
  const files=fs.readFileSync(dir+'/install.sql','utf8').replace('SOURCE schema.sql;',fs.readFileSync(dir+'/schema.sql','utf8').trim()).replace('SOURCE seed.sql;\n','').trim().split(/\r?\n/).map(s=>s.slice(7,-1));
  assert.equal(files.at(-1),'saas_pm_triggers.sql');
  assert.deepEqual(files.filter(f=>f!=='seed.sql').sort(),fs.readdirSync(dir).filter(f=>f.startsWith('saas_pm_')).sort());
  const [rows]=await db.query('SHOW PROCEDURE STATUS WHERE Db=DATABASE()');
  assert.deepEqual(rows.map(x=>x.Name).sort(),['sp_create_project','sp_create_task']);
  assert.ok((await db.query('SHOW TRIGGERS'))[0].length>=5);
});
