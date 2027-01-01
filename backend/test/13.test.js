const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

const payments=require('../payments');
const Stripe=require('stripe');
const secret='whsec_fixture';
const stripe=new Stripe('sk_test_fixture');
const post=async(object,valid=true)=>{
  const event={type:'checkout.session.completed',data:{object}};
  const signature=stripe.webhooks.generateTestHeaderString({payload:JSON.stringify(event),secret:valid?secret:'wrong'});
  return request('/payments/webhook',null,'POST',event,{'stripe-signature':signature});
};
test('the client cannot settle bills and signed receipts must match amount, tenant and checkout',async()=>{
  process.env.STRIPE_WEBHOOK_SECRET=secret;
  process.env.FRONTEND_URL='http://localhost:5500';
  const session={id:'cs_test_1',mode:'payment',payment_status:'paid',currency:'inr',amount_total:29900};
  stripe.checkout.sessions.create=async data=>{
    assert.equal(data.line_items[0].price_data.unit_amount,29900);
    session.metadata=data.metadata;
    return {id:session.id,url:'https://checkout.stripe.com/test'};
  };
  payments.gateway=()=>stripe;
  const bill=(await request('/admin/subscription',token(),'PUT',{plan:'pro'})).data;
  const path='/admin/billing/'+bill.id;
  assert.equal((await request(path+'/pay',token(),'PATCH')).status,404);
  assert.equal((await request(path+'/checkout',token(4,'admin',2),'POST')).status,404);
  assert.equal((await request(path+'/checkout',token(),'POST')).status,200);
  const status=async()=>(await db.query('SELECT status FROM billing_summary WHERE id=?',[bill.id]))[0][0].status;
  assert.equal((await post(session,false)).status,400);
  for(const change of [{amount_total:1},{currency:'usd'},{id:'other'},{payment_status:'unpaid'},{metadata:{tenant_id:'2',bill_id:String(bill.id)}}]){
    await post({...session,...change});
    assert.equal(await status(),'pending');
  }
  assert.equal((await post(session)).status,200);
  assert.equal((await post(session)).status,200);
  assert.equal(await status(),'paid');
  const [[tenant]]=await db.query('SELECT plan,subscription_end=CURDATE()+INTERVAL 1 MONTH covered FROM tenants WHERE tenant_id=1');
  assert.equal(tenant.plan,'pro');
  assert.equal(tenant.covered,1);
});
