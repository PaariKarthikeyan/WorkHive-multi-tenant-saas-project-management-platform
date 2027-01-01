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

test('the signup form carries annual and lifetime selections through to the invoice',async()=>{
  const html=require('node:fs').readFileSync(__dirname+'/../../frontend/register.html','utf8');
  const payload=html.split('body: JSON.stringify(')[1].split('}),')[0]+'}';
  const landing=require('node:fs').readFileSync(__dirname+'/../../frontend/landing.html','utf8');
  assert.ok(landing.includes("url.searchParams.set('cycle',tab)"));
  for (const [billingCycle,charge] of [['annual',2999],['lifetime',4999]]) {
    const form={firstname:'Test',lastname:'User',orgname:'Example',email:billingCycle+'@example.test',
      secondaryemail:'recovery'+billingCycle+'@example.test',password:'Example123!',phone:'1234567890'};
    const body=require('node:vm').runInNewContext('('+payload+')',{form,selectedPlan:'pro',billingCycle});
    const result=await request('/auth/register',null,'POST',body);
    assert.equal(result.status,201);
    assert.equal(result.data.invoice.billing_cycle,billingCycle);
    assert.equal(result.data.invoice.total_due,charge);
  }
});
