const test = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./support');

const fs=require('node:fs');
const path=require('node:path');
const dir=path.resolve(__dirname,'../..');
const docs=fs.readFileSync(path.join(dir,'README.md'),'utf8');
test('README links, onboarding, migration order and pricing match the checkout',async()=>{
  for (const [,href] of docs.matchAll(/\]\(([^)]+)\)/g)) {
    if(href.startsWith('#')||href.startsWith('https://'))continue;
    if(href.startsWith('http://localhost:3000')){
      assert.equal((await request(new URL(href).pathname.slice(4))).status,200);
      continue;
    }
    const file=href.replace('http://localhost:5500/','frontend/');
    assert.ok(fs.existsSync(path.join(dir,file)),file);
  }
  const migrations=fs.readdirSync(dir+'/database/migrations').sort();
  assert.deepEqual(Array.from(docs.matchAll(/SOURCE migrations\/([^;]+);/g),m=>m[1]),migrations);
  for(const plan of Object.keys(require('../middleware/planLimits'))){
    const row=docs.split('\n').find(s=>s.toLowerCase().startsWith('| '+plan+' |'));
    for(const cycle of ['monthly','annual','lifetime']){
      assert.ok(row.includes('₹'+require('../prices')(plan,cycle).toLocaleString('en-IN')));
    }
  }
  assert.ok(docs.includes('npm --prefix backend test'));
  assert.ok(docs.includes('source install.sql'));
});
