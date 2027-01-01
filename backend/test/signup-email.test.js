const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request } = require('./support');

const signup = (admin_email, secondary_email) => request('/auth/register', null, 'POST', {
  org_name: 'Signup test', admin_name: 'Test Admin', admin_password: 'TestSignup123!',
  admin_email, secondary_email, phone: '+91 98765 43210', plan: 'free'
});

test('new recovery emails work and changing one cannot resolve a duplicate work email', async () => {
  const work = 'owner@example.test';
  const recovery = 'backup@example.test';
  assert.equal((await signup('  OWNER@example.test ', ' Backup@example.test  ')).status, 201);
  const [[saved]] = await db.query('SELECT email,secondary_email FROM users WHERE email=?', [work]);
  assert.equal(saved.email, work);
  assert.equal(saved.secondary_email, recovery);

  for (const other of ['fresh@example.test', 'another@example.test']) {
    const taken = await signup('OWNER@example.test', other);
    assert.equal(taken.status, 409);
    assert.equal(taken.field, 'admin_email');
    assert.match(taken.error, /work email/i);
  }
  assert.equal((await signup('new@example.test', 'fresh@example.test')).status, 201);
});

test('only genuine conflicts and malformed recovery addresses block registration', async () => {
  const counts = async () => (await db.query(
    'SELECT (SELECT COUNT(*) FROM users) AS accounts, (SELECT COUNT(*) FROM tenants) AS workspaces'
  ))[0][0];
  await db.query("UPDATE users SET secondary_email='taken@example.test' WHERE user_id=2");
  const before = await counts();
  const work = 'test-admin@example.test';
  for (const address of ['U1@example.test', ' TAKEN@EXAMPLE.TEST ']) {
    const conflict = await signup(work, address);
    assert.equal(conflict.status, 409);
    assert.equal(conflict.field, 'secondary_email');
  }
  for (const address of [' TEST-ADMIN@example.test ', 'invalid@', 'a@b.test more', ['a@example.test']]) {
    const bad = await signup(work, address);
    assert.equal(bad.status, 400);
    assert.equal(bad.field, 'secondary_email');
  }
  assert.deepEqual(await counts(), before);
  assert.equal((await signup(work, 'backup+team@example.test')).status, 201);
});
