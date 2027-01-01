const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('audit actor is the creator and totals follow project status',async()=>{
  const res=await request('/admin/projects',token(4,'admin',2),'POST',{name:'Audit'});
  assert.equal(res.status,201);
  const id=res.data.project_id;
  const [[log]]=await db.query("SELECT actor_id FROM activity_logs WHERE entity_type='project' AND entity_id=?",[id]);
  assert.equal(log.actor_id,4);
  for(const [status,expected] of [['on_hold',1],['completed',1],['active',2]]){
    await db.query('UPDATE projects SET status=? WHERE project_id=?',[status,id]);
    assert.equal((await db.query('SELECT active_projects n FROM analytics_summary WHERE tenant_id=2'))[0][0].n,expected);
  }
});
