const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('only the owning tenant and assigned manager can create tasks', async () => {
  for(const [path,bearer,body] of [['admin',token(),{name:'A'}],['manager',token(2,'manager'),{title:'M'}]]) {
    const create = project_id=>request('/'+path+'/tasks',bearer,'POST',{project_id,...body});
    assert.ok([400,404].includes((await create(2)).status));
    assert.equal((await create(1)).status,201);
  }
  await db.query("CALL sp_create_task(2,1,NULL,'bad',NULL,'medium',NULL,@id,@err)");
  assert.equal((await db.query('SELECT COUNT(*) n FROM tasks WHERE project_id=2'))[0][0].n,0);
});
