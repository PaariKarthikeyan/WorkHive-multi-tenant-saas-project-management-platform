const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('only successful assignments notify the employee, once',async()=>{
  await db.query("INSERT INTO tasks(project_id,assigned_by,name) VALUES (1,2,'My task'),(2,5,'Other')");
  const assign=id=>request('/manager/tasks/'+id+'/assign',token(2,'manager'),'PUT',{user_id:3});
  for(const id of [2,999])assert.equal((await assign(id)).status,404);
  assert.equal((await assign(1)).status,200);
  assert.equal((await assign(1)).status,200);
  const [rows]=await db.query('SELECT message FROM notifications WHERE user_id=3');
  assert.equal(rows.length,1);
  assert.match(rows[0].message,/My task/);
});
