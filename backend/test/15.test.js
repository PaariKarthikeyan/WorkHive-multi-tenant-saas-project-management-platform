const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('project edits persist the estimate and reject foreign teams',async()=>{
  const update=team_id=>request('/admin/projects/1',token(),'PUT',{team_id,name:'Updated',description:'Details',
    type:'Web',priority:'high',status:'active',estimated_end_date:'2030-01-05'});
  assert.equal((await update(2)).status,400);
  assert.equal((await update(1)).status,200);
  const [[project]]=await db.query('SELECT CAST(est_end_date AS CHAR) d FROM projects WHERE project_id=1');
  assert.equal(project.d,'2030-01-05');
});
