const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

const {renewDue}=require('../billing');
test('renewals respect annual and lifetime coverage and serialize duplicate jobs',async()=>{
  await db.query("UPDATE tenants SET plan='pro',billing_cycle='annual',subscription_end=CURDATE()+INTERVAL 6 MONTH WHERE tenant_id=1");
  await db.query("UPDATE tenants SET plan='ultra',billing_cycle='lifetime',subscription_end=NULL WHERE tenant_id=2");
  await renewDue();
  const bills=async()=>(await db.query('SELECT * FROM billing_summary'))[0];
  assert.equal((await bills()).length,0);
  await db.query('UPDATE tenants SET subscription_end=CURDATE() WHERE tenant_id=1');
  await Promise.all([renewDue(),renewDue()]);
  assert.equal((await bills()).length,1);
  assert.equal(Number((await bills())[0].total_due),2999);
  const buy=()=>request('/admin/subscription',token(4,'admin',2),'PUT',{plan:'enterprise',billing_cycle:'lifetime'});
  const [a,b]=await Promise.all([buy(),buy()]);
  assert.equal(a.status,200);
  assert.equal(a.data.id,b.data.id);
  assert.equal((await bills()).length,2);
  assert.equal((await bills())[1].period_end,null);
  assert.equal((await db.query('SELECT plan FROM tenants WHERE tenant_id=2'))[0][0].plan,'ultra');
});
