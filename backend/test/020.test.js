const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./support');

test('020 restores only verified pending invoice plans and reports unresolved rows', async () => {
  const sql = fs.readFileSync(path.join(__dirname, '../../database/migrations/020_verified_invoice_plans.sql'), 'utf8');
  const conn = await db.getConnection();
  try {
    await conn.query("UPDATE tenants SET plan='ultra'");
    await conn.query(`INSERT INTO subscriptions (tenant_id,plan_type,current_period_start)
      VALUES (1,'ultra','2026-01-01')`);
    await conn.query(`INSERT INTO billing_summary
      (tenant_id,billing_period,total_due,status,plan,checkout_id) VALUES
      (1,'2026-04',299,'pending',NULL,NULL),
      (1,'2026-04',299,'pending',NULL,NULL),
      (2,'2026-04',299,'pending',NULL,NULL),
      (1,'2026-04',299,'paid',NULL,NULL),
      (1,'2026-04',299,'pending','ultra',NULL),
      (1,'2026-04',299,'pending',NULL,'existing'),
      (1,'2026-04',299,'pending',NULL,NULL)`);
    const invoices = async () => (await conn.query('SELECT * FROM billing_summary ORDER BY id'))[0];
    const before = await invoices();
    const migrate = async () => {
      let result;
      for (const statement of sql.split(';')) {
        if (statement.trim()) [result] = await conn.query(statement);
      }
      return result.map(row => row.id);
    };
    assert.deepEqual(await migrate(), [1,2,6,7,3]);
    assert.deepEqual(await invoices(), before);
    const proof = id => ({ id, tenant_id: 1, billing_period: '2026-04',
      billing_cycle: 'monthly', total_due: '299.00', plan: 'pro' });
    for (const mismatch of [{ total_due: '199.00' }, { billing_cycle: 'annual' },
      { billing_period: '2026-03' }, { plan: 'invalid' }]) {
      await conn.query('SET @verified_invoice_plans=?', [JSON.stringify([{ ...proof(1), ...mismatch }])]);
      await migrate();
      assert.deepEqual(await invoices(), before);
    }
    const evidence = [1,3,4,5,6,7].map(proof);
    evidence.push({ ...proof(7), plan: 'ultra' });
    await conn.query('SET @verified_invoice_plans=?', [JSON.stringify(evidence)]);
    assert.deepEqual(await migrate(), [2,6,7,3]);
    const expected = before.map(row => row.id === 1 ? { ...row, plan: 'pro' } : row);
    assert.deepEqual(await invoices(), expected);
    assert.deepEqual(await migrate(), [2,6,7,3]);
    assert.deepEqual(await invoices(), expected);
  } finally {
    conn.release();
  }
});
