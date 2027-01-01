const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('both subscription endpoints use tenant dates and enforce expiry for each role',async()=>{
  await db.query("UPDATE tenants SET plan='pro',subscription_status='active',subscription_end=CURDATE() WHERE tenant_id=1");
  const admin=await request('/admin/subscription',token());
  const generic=await request('/subscription/status',token());
  assert.equal(admin.data.expired,true);
  assert.equal(admin.data.subscription_end,generic.data.subscription_end);
  for (const [path,who] of [['admin/projects',token()],['manager/projects',token(2,'manager')],['employee/tasks',token(3,'employee')]]) {
    assert.equal((await request('/'+path,who)).status,402);
  }
  assert.equal((await request('/admin/projects',token(4,'admin',2))).status,200);
  const renew=await request('/subscription/renew',token(),'POST',{plan:'ultra'});
  assert.equal(renew.data.status,'pending');
  assert.equal((await request('/admin/projects',token())).status,402);
  await db.query("UPDATE tenants SET subscription_end=CURDATE()+INTERVAL 1 DAY WHERE tenant_id=1");
  assert.equal((await request('/admin/projects',token())).status,200);
});
