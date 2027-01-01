const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('concurrent creation returns the exact ID and error for each request',async()=>{
  await db.query("UPDATE tenants SET plan='enterprise' WHERE tenant_id=1");
  for(const kind of ['projects','tasks']){
    const field=kind==='projects'?'project_id':'task_id';
    await Promise.all(Array.from({length:15},async(_,i)=>{
      const name='item'+i;
      const res=await request('/admin/'+kind,token(),'POST',{name,project_id:1});
      assert.equal(res.status,201);
      const [[row]]=await db.query('SELECT name FROM '+kind+' WHERE '+field+'=?',[res.data[field]]);
      assert.equal(row.name,name);
    }));
  }
  const err=await request('/admin/tasks',token(),'POST',{name:'Invalid',project_id:1,assigned_to:6});
  assert.equal(err.status,400);
});
