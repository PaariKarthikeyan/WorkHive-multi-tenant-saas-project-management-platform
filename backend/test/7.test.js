const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('real registration form creates an admin with recovery fields', async()=>{
  const html=require('node:fs').readFileSync(__dirname+'/../../frontend/register.html','utf8');
  const payload=html.split('body: JSON.stringify(')[1].split('}),')[0]+'}';
  const form={firstname:'A',lastname:'B',orgname:'Org',email:'a@example.test',password:'Register123!',
    secondaryemail:'b@example.test',phone:'9876543210',twofactorenabled:true};
  const body=require('node:vm').runInNewContext('('+payload+')',{form,selectedPlan:'free'});
  const res=await request('/auth/register',null,'POST',body);
  assert.equal(res.status,201);
  const [[row]]=await db.query('SELECT secondary_email,two_factor_enabled FROM users WHERE email=?',[form.email]);
  assert.equal(row.secondary_email,form.secondaryemail);
  assert.equal(row.two_factor_enabled,1);
});
