const Stripe = require('stripe');
const db = require('./db');
const transaction = require('./transaction');

function gateway() {
  const { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, FRONTEND_URL } = process.env;
  if (!STRIPE_SECRET_KEY || !STRIPE_WEBHOOK_SECRET || !FRONTEND_URL) {
    throw Object.assign(new Error('Checkout is unavailable. Contact the workspace operator.'),{status:503});
  }
  return new Stripe(STRIPE_SECRET_KEY, {timeout:10000});
}

async function checkout(req,res,next) {
  try {
    const [[bill]] = await db.query(
      'SELECT * FROM billing_summary WHERE id=? AND tenant_id=?',
      [req.params.id,req.user.tenant_id]
    );
    if (!bill) return res.status(404).json({success:false,error:'Invoice not found.'});
    if (bill.status==='paid' || !bill.plan || Number(bill.total_due)<=0) {
      return res.status(409).json({success:false,error:'Invoice unavailable for checkout.'});
    }
    const stripe = module.exports.gateway();
    const sessions = stripe.checkout.sessions;
    if (bill.checkout_id) {
      const previous = await sessions.retrieve(bill.checkout_id);
      if (previous.status==='open') return res.json({success:true,url:previous.url});
      if (previous.status!=='expired') {
        return res.status(409).json({success:false,error:'Awaiting payment confirmation.'});
      }
    }
    const dashboard = new URL('admin/dashboard.html', process.env.FRONTEND_URL.replace(/\/?$/, '/')).href;
    const session = await sessions.create({
      mode:'payment',
      success_url:dashboard+'?checkout=return', cancel_url:dashboard+'?checkout=cancel',
      metadata:{tenant_id:String(bill.tenant_id),bill_id:String(bill.id)},
      line_items:[{quantity:1,price_data:{
        currency:'inr',unit_amount:Math.round(Number(bill.total_due)*100),
        product_data:{name:bill.plan+' · '+bill.billing_cycle+' · Invoice '+bill.id}
      }}]
    },{idempotencyKey:'invoice-'+bill.id+'-'+(bill.checkout_id || 'first')});
    const [updated] = await db.query(
      `UPDATE billing_summary SET checkout_id=? WHERE id=? AND status<>'paid'
       AND (checkout_id <=> ? OR checkout_id=?)`,[session.id,bill.id,bill.checkout_id,session.id]
    );
    if (!updated.affectedRows) return res.status(409).json({success:false,error:'Refresh your invoice.'});
    res.json({success:true,url:session.url});
  } catch (err) {
    if (err.status===503) return res.status(503).json({success:false,error:err.message});
    if (err.type?.startsWith('Stripe')) return res.status(502).json({success:false,error:'Payment provider unavailable.'});
    next(err);
  }
}

async function webhook(req,res) {
  let event;
  try {
    const stripe=module.exports.gateway();
    event=stripe.webhooks.constructEvent(req.body,req.get('stripe-signature'),process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return res.sendStatus(400);
  }
  const session=event.data.object;
  if (!['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)
      || session.payment_status!=='paid' || session.currency!=='inr' || session.mode!=='payment') {
    return res.sendStatus(200);
  }
  const {tenant_id,bill_id}=session.metadata || {};
  if (!tenant_id || !bill_id) return res.sendStatus(400);
  await transaction(async conn=>{
    await conn.query('SELECT tenant_id FROM tenants WHERE tenant_id=? FOR UPDATE',[tenant_id]);
    const [[bill]]=await conn.query(
      'SELECT * FROM billing_summary WHERE tenant_id=? AND id=? AND checkout_id=? FOR UPDATE',
      [tenant_id,bill_id,session.id]
    );
    if (!bill || bill.status==='paid' || !bill.plan ||
        Math.round(Number(bill.total_due)*100)!==session.amount_total) return;
    // Coverage begins on settlement. Replayed events return before this block.
    await conn.query(
      `UPDATE billing_summary SET status='paid',period_start=CURDATE(),
       period_end=CASE billing_cycle WHEN 'annual' THEN CURDATE()+INTERVAL 1 YEAR
                   WHEN 'monthly' THEN CURDATE()+INTERVAL 1 MONTH ELSE NULL END WHERE id=?`,[bill.id]
    );
    await conn.query(
      `UPDATE tenants t JOIN billing_summary b ON t.tenant_id=b.tenant_id
       SET t.plan=b.plan,t.billing_cycle=b.billing_cycle,t.subscription_status='active',
           t.subscription_start=b.period_start,t.subscription_end=b.period_end
       WHERE b.id=?`,[bill.id]
    );
  });
  res.sendStatus(200);
}

module.exports = { gateway, checkout, webhook };
