const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('chat quotes respect teams and deletion', async () => {
  const send=(id,reply_to_id)=>request('/employee/chat',token(id,'employee',id===3?1:2),'POST',{message:'Hello',reply_to_id});
  const parent=(await send(3)).data.message_id;
  assert.equal((await send(6,parent)).status,404);
  assert.equal((await send(3,parent)).data.reply_to_message,'Hello');
  await db.query('INSERT INTO team_message_deletions (message_id,user_id) VALUES (?,3)',[parent]);
  assert.equal((await send(3,parent)).status,404);
  const hidden=await request('/employee/chat',token(3,'employee'));
  assert.equal(hidden.data.find(x=>x.reply_to_id===parent).reply_to_message,null);
  await db.query('DELETE FROM team_message_deletions WHERE user_id=3');
  await db.query('UPDATE team_messages SET is_deleted=1 WHERE message_id=?',[parent]);
  assert.equal((await send(3,parent)).status,404);
  const list=await request('/employee/chat',token(3,'employee'));
  assert.equal(list.data.find(x=>x.reply_to_id===parent).reply_to_message,null);
});
