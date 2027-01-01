const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('delivery failures invalidate issued codes and SMS requires gateway acceptance',async()=>{
  const {mail}=require('./support');
  const login=()=>request('/auth/login',null,'POST',{email:'u1@example.test',password:'Fixture123!'});
  await db.query('UPDATE users SET two_factor_enabled=1 WHERE user_id=1');
  assert.equal((await login()).status,409);
  await db.query("UPDATE users SET secondary_email='other@example.test',phone='1234567890' WHERE user_id=1");
  mail.fail=true;
  assert.equal((await login()).status,503);
  assert.equal((await db.query('SELECT reset_token FROM users WHERE user_id=1'))[0][0].reset_token,null);
  mail.fail=false;
  assert.equal((await login()).requires_2fa,true);
  const recover=()=>request('/auth/forgot-password',null,'POST',{work_email:'u1@example.test',identifier:'1234567890'});
  delete process.env.SMS_GATEWAY_URL;
  assert.equal((await recover()).status,503);
  const original=global.fetch;
  process.env.SMS_GATEWAY_URL='https://sms.example.test/';
  process.env.SMS_GATEWAY_TOKEN='test';
  let message;
  global.fetch=(url,opts)=>{
    if(url!==process.env.SMS_GATEWAY_URL)return original(url,opts);
    message=JSON.parse(opts.body);
    return new Response('',{status:202});
  };
  try{
    assert.equal((await recover()).status,200);
    assert.equal(message.to,'1234567890');
    assert.match(message.message,/\d{6}/);
  }finally{global.fetch=original;}
});
