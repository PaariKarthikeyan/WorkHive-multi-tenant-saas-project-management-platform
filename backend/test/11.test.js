const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('all monthly prices match the dashboard, landing, signup and renewal',async()=>{
  const price=require('../prices');
  const html=f=>require('node:fs').readFileSync(__dirname+'/../../frontend/'+f,'utf8');
  for (const [plan,amount] of Object.entries({free:0,pro:299,ultra:499,enterprise:999})) {
    assert.equal(price(plan,'monthly'),amount);
    assert.ok(html('landing.html').includes('data-monthly="'+amount+'"'));
    for(const f of ['register.html','js/subscription-check.js','admin/dashboard.html']){
      if(amount) assert.ok(html(f).includes('₹'+amount),f+plan);
    }
  }
  assert.throws(()=>price('ultra','invalid'));
  assert.equal((await request('/admin/subscription',token(),'PUT',{plan:'pro',billing_cycle:'bad'})).status,400);
});
