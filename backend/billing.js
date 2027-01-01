const db = require('./db');
const transaction = require('./transaction');
const price = require('./prices');

async function invoice(conn, tenantId, plan, cycle, scheduled = false) {
  if (typeof plan!=='string' || typeof cycle!=='string') {
    throw Object.assign(new Error('Invalid plan or cycle.'),{status:400});
  }
  const amount = price(plan, cycle);
  const [[tenant]] = await conn.query(
    `SELECT plan,billing_cycle,subscription_end > CURDATE() AS covered
     FROM tenants WHERE tenant_id=? AND is_active=1 FOR UPDATE`, [tenantId]
  );
  if (!tenant) throw Object.assign(new Error('Workspace unavailable.'),{status:404});
  if (scheduled && (tenant.covered || tenant.plan === 'free' || tenant.billing_cycle === 'lifetime'
      || tenant.plan !== plan || tenant.billing_cycle !== cycle)) return null;

  const [[pending]] = await conn.query(
    "SELECT * FROM billing_summary WHERE tenant_id=? AND status IN ('pending','overdue') ORDER BY id DESC LIMIT 1 FOR UPDATE",
    [tenantId]
  );
  if (pending) {
    if (scheduled || (pending.plan === plan && pending.billing_cycle === cycle)) return pending;
    throw Object.assign(new Error('An unpaid invoice already exists. Review billing history.'),{status:409});
  }

  if (!amount) {
    await conn.query(`UPDATE tenants SET plan='free', billing_cycle='monthly',subscription_start=CURDATE(),
      subscription_end=NULL,subscription_status='active' WHERE tenant_id=?`,[tenantId]);
    return null;
  }
  if (tenant.plan === plan && tenant.billing_cycle === cycle &&
      (tenant.covered || cycle === 'lifetime')) {
    throw Object.assign(new Error('This subscription is already covered.'),{status:409});
  }
  const [insert] = await conn.query(
    `INSERT INTO billing_summary
     (tenant_id,plan,billing_cycle,billing_period,base_charge,total_due,period_start,period_end,status)
     VALUES (?,?,?,DATE_FORMAT(CURDATE(),'%Y-%m'),?,?,CURDATE(),
       CASE ? WHEN 'annual' THEN DATE_ADD(CURDATE(),INTERVAL 1 YEAR)
              WHEN 'monthly' THEN DATE_ADD(CURDATE(),INTERVAL 1 MONTH) ELSE NULL END,'pending')`,
    [tenantId,plan,cycle,amount,amount,cycle]
  );
  return {id:insert.insertId,plan,billing_cycle:cycle,total_due:amount,status:'pending'};
}

async function changePlan(req,res,next) {
  try {
    const { plan, billing_cycle = 'monthly' } = req.body;
    const bill = await transaction(conn => invoice(conn,req.user.tenant_id,plan,billing_cycle));
    res.json({success:true,data:bill,message:bill?'Invoice ready. Payment required for activation.':'Free plan active.'});
  } catch (err) {
    if (err.status) return res.status(err.status).json({success:false,error:err.message});
    next(err);
  }
}

async function renewDue() {
  const [tenants] = await db.query(
    `SELECT tenant_id,plan,billing_cycle FROM tenants
     WHERE is_active=1 AND plan<>'free' AND billing_cycle IN ('monthly','annual')
     AND subscription_end<=CURDATE()`
  );
  for (const tenant of tenants) {
    await transaction(conn => invoice(conn,tenant.tenant_id,tenant.plan,tenant.billing_cycle,true));
  }
}

module.exports = { invoice, changePlan, renewDue };
