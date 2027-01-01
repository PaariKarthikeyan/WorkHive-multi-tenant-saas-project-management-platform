const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

const fs=require('node:fs');
const dir=__dirname+'/../../database/';
test('distributed SQL contains no account rows or password hashes',()=>{
  const login=fs.readFileSync(dir+'../frontend/login.html','utf8');
  assert.doesNotMatch(login,/demo-pill|fill\(email\)|Quick demo logins/);
  for(const file of fs.readdirSync(dir).filter(x=>x.endsWith('.sql'))){
    const sql=fs.readFileSync(dir+file,'utf8');
    assert.doesNotMatch(sql,/INSERT INTO .?users.?\s|\$2[aby]\$\d{2}\$/i,file);
    if(file.endsWith('_users.sql'))assert.doesNotMatch(sql,/^INSERT /m);
  }
});
