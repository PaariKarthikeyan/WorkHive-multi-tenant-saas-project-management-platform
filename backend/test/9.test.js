const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('canonical setup supports registration, chat, billing and attendance fields',async()=>{
  for(const sql of ['SELECT secondary_email,reset_token_expiry FROM users','SELECT team_id,est_end_date FROM projects',
    'SELECT clock_in,clock_out FROM attendance','SELECT subscription_end FROM tenants','SELECT reply_to_id FROM team_messages']){
    await db.query(sql);
  }
  assert.equal((await db.query('SELECT COUNT(*) n FROM roles'))[0][0].n,3);
});
