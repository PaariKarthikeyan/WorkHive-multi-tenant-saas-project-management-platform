const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('owner billing cannot be run by HTTP',async ()=>{
  process.env.PLATFORM_OWNER_USER_ID='1';
  for (const who of [null,token()]) {
    const res = await request('/owner/run-billing',who);
    assert.ok([401,403,404].includes(res.status));
  }
  assert.deepEqual((await db.query('SELECT id FROM billing_summary'))[0], []);
});
