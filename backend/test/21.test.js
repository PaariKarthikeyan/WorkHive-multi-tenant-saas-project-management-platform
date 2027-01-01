const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('the latest fifty visible messages are ordered even with equal timestamps',async()=>{
  const rows=Array.from({length:55},(_,i)=>[1,3,'msg'+i,'2026-03-01 00:00:00']);
  await db.query('INSERT INTO team_messages (team_id,sender_id,message,created_at) VALUES ?',[rows]);
  await db.query('INSERT INTO team_message_deletions (message_id,user_id) VALUES (54,3)');
  const {data}=await request('/employee/chat',token(3,'employee'));
  assert.deepEqual(data.map(x=>x.message_id),Array.from({length:51},(_,i)=>i+5).filter(x=>x!==54));
});
