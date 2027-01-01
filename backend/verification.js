const { randomInt, createHmac } = require('node:crypto');
const db = require('./db');

function digest(userId, purpose, code) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update(JSON.stringify([Number(userId), purpose, String(code)])).digest('hex');
}

async function issue(userId, purpose) {
  const code = String(randomInt(100000, 1000000));
  await db.query(
    'UPDATE users SET reset_token=?, reset_token_expiry=DATE_ADD(NOW(),INTERVAL 10 MINUTE) WHERE user_id=?',
    [digest(userId, purpose, code), userId]
  );
  return code;
}

async function consume(userId, purpose, code) {
  if (!/^\d{6}$/.test(String(code))) return false;
  const [result] = await db.query(
    `UPDATE users SET reset_token=NULL, reset_token_expiry=NULL
     WHERE user_id=? AND is_active=1 AND reset_token=? AND reset_token_expiry>NOW()`,
    [userId, digest(userId, purpose, code)]
  );
  return result.affectedRows === 1;
}
module.exports = { issue, consume };
