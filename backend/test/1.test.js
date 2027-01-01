const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('owner data requires a live designated admin', async () => {
  process.env.PLATFORM_OWNER_USER_ID = '1';
  const path = '/owner/organisations';
  assert.equal((await request(path)).status, 401);
  assert.equal((await request(path,token(4,'admin',2))).status, 403);
  assert.equal((await request(path,token(2,'manager'))).status, 403);
  assert.equal((await request(path,token())).data.orgs.length, 2);
  await db.query('UPDATE users SET is_active=0 WHERE user_id=1');
  assert.equal((await request(path,token())).status, 401);
});
