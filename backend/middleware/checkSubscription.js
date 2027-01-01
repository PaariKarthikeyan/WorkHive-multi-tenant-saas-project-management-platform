const db = require('../db');

// subscription_end is the first day outside the purchased period.
async function checkSubscription(req,res,next) {
  const [[tenant]] = await db.query(
    `SELECT plan,billing_cycle,subscription_status AS status,
      DATE_FORMAT(subscription_end,'%Y-%m-%d') AS subscription_end,
      DATEDIFF(subscription_end,CURDATE()) AS remaining
     FROM tenants WHERE tenant_id=? AND is_active=1`,[req.user.tenant_id]
  );
  if (!tenant) return res.status(403).json({success:false,error:'Workspace unavailable.'});
  const expired = tenant.status==='expired' || (tenant.remaining!==null && tenant.remaining<=0);
  req.subscription = {
    plan:tenant.plan, billing_cycle:tenant.billing_cycle, subscription_end:tenant.subscription_end,
    status:expired ? 'expired' : tenant.status, expired,
    daysLeft:tenant.remaining===null ? null : Math.max(0,tenant.remaining)
  };
  next();
}

function requireActive(req,res,next) {
  if (req.subscription.expired) {
    return res.status(402).json({success:false,error:'Subscription expired. Ask your administrator to renew.'});
  }
  next();
}

module.exports = checkSubscription;
module.exports.requireActive = requireActive;
