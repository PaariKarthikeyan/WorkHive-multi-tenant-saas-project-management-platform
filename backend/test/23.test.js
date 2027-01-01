const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

test('landing dashboard link resolves for guests and every role',()=>{
  const fs=require('node:fs');
  const dir=__dirname+'/../../frontend/';
  const page=fs.readFileSync(dir+'landing.html','utf8');
  const script=page.split('<script>').at(-1).split('</script>')[0];
  for (const role of [null,'employee','admin','manager']) {
    const link={href:'login.html'};
    require('node:vm').runInNewContext(script,{document:{getElementById:()=>link},
      localStorage:{getItem:k=>k==='user'?JSON.stringify({role}):role}});
    assert.equal(link.href,role?role+'/dashboard.html':'login.html');
    assert.ok(fs.existsSync(dir+link.href));
  }
});
