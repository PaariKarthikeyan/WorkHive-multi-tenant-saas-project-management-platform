const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('sign out others rotates this session and invalidates only the same user',async()=>{
  const old=token();
  const res=await request('/profile/signout-all',old,'POST');
  assert.ok(res.token);
  assert.equal((await request('/profile',old)).status,401);
  assert.equal((await request('/profile',res.token)).status,200);
  assert.equal((await request('/profile',token(2,'manager'))).status,200);
  const login=await request('/auth/login',null,'POST',{email:'u1@example.test',password:'Fixture123!'});
  assert.equal((await request('/profile',login.data.token)).status,200);
});
