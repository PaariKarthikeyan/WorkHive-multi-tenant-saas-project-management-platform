const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

const codes = require('../verification');
test('codes reject wrong purpose, replay, expiry and disabled accounts',async()=>{
  await db.query("UPDATE users SET two_factor_enabled=1,secondary_email='second@example.test' WHERE user_id=1");
  const verify = otp=>request('/auth/verify-2fa',null,'POST',{user_id:1,otp});
  const reset=await codes.issue(1,'reset');
  assert.equal((await verify(reset)).status,401);
  assert.equal(await codes.consume(1,'security',reset),false);
  assert.equal(await codes.consume(1,'reset',reset),true);
  const login=await codes.issue(1,'login');
  assert.equal((await verify(login)).status,200);
  assert.equal((await verify(login)).status,401);
  const expired=await codes.issue(1,'login');
  await db.query('UPDATE users SET reset_token_expiry=NOW() WHERE user_id=1');
  assert.equal((await verify(expired)).status,401);
  const inactive=await codes.issue(1,'login');
  await db.query('UPDATE users SET is_active=0 WHERE user_id=1');
  assert.equal((await verify(inactive)).status,401);
});
