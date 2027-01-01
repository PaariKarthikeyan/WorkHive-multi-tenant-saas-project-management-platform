const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('signup saves the selected monthly invoice and requires verified payment for access',async()=>{
  const html=require('node:fs').readFileSync(__dirname+'/../../frontend/register.html','utf8');
  assert.doesNotMatch(html,/Processing payment|await new Promise/);
  const body={org_name:'Test',admin_name:'Admin Test',admin_email:'new@example.test',admin_password:'NewAdmin123!',plan:'ultra'};
  assert.equal((await request('/auth/register',null,'POST',{...body,plan:'invalid'})).status,400);
  const result=await request('/auth/register',null,'POST',body);
  assert.equal(result.status,201);
  const {tenant_id,user_id,invoice}=result.data;
  assert.equal(invoice.total_due,499);
  const sub=await request('/admin/subscription',token(user_id,'admin',tenant_id));
  assert.equal(sub.data.plan,'free');
  assert.equal(sub.data.billingHistory[0].status,'pending');
  assert.equal(sub.data.billingHistory[0].plan,'ultra');
});
