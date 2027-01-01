const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./support');

test('019 rebuilds per-tenant counts, including empty and missing summaries', async () => {
  const sql = fs.readFileSync(path.join(__dirname, '../../database/migrations/019_recalculate_analytics.sql'), 'utf8');
  await db.query("INSERT INTO tenants (name) VALUES ('Empty')");
  await db.query("INSERT INTO projects (tenant_id,name,status) VALUES (1,'Closed','completed')");
  await db.query(`INSERT INTO tasks (project_id,assigned_by,name,status) VALUES
    (1,1,'First','pending'), (1,1,'Second','in_progress'),
    (3,1,'Third','completed'), (2,4,'Fourth','completed')`);
  await db.query('UPDATE analytics_summary SET total_projects=8, active_projects=6, total_tasks=9, completed_tasks=7, pending_tasks=8, inprogress_tasks=4, total_teams=5, total_employees=12 WHERE tenant_id=1');
  await db.query('DELETE FROM analytics_summary WHERE tenant_id=2');
  await db.query('INSERT INTO analytics_summary (tenant_id,total_tasks) VALUES (3,9)');

  const counts = async () => (await db.query(`SELECT tenant_id,total_projects,active_projects,
    total_tasks,completed_tasks,pending_tasks,inprogress_tasks,total_teams,total_employees
    FROM analytics_summary ORDER BY tenant_id`))[0].map(row => Object.values(row));
  const expected = [
    [1,2,1,3,1,1,1,5,12],
    [2,1,1,1,1,0,0,0,0],
    [3,0,0,0,0,0,0,0,0]
  ];
  await db.query(sql);
  assert.deepEqual(await counts(), expected);
  await db.query(sql);
  assert.deepEqual(await counts(), expected);
  assert.equal((await db.query('SELECT COUNT(*) n FROM tasks'))[0][0].n, 4);
});
