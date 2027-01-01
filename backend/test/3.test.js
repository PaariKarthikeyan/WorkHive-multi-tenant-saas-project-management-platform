const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('tenant and role checks cover manager, team and employee', async () => {
  for (const manager_id of [3,5]) {
    assert.equal((await request('/admin/teams',token(),'POST',{team_name:'X',manager_id})).status,400);
  }
  for (const [id,user_id] of [[1,6],[2,3],[1,2]]) {
    assert.equal((await request('/admin/teams/'+id+'/members',token(),'POST',{user_id})).status,409);
  }
  assert.equal((await request('/admin/teams/2/members/6',token(),'DELETE')).status,404);
  assert.equal((await request('/admin/teams/1/members/3',token(),'DELETE')).status,200);
  assert.equal((await request('/admin/teams/1/members',token(),'POST',{user_id:3})).status,200);
});
