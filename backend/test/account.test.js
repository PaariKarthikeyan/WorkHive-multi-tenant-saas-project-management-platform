const test = require('node:test');
const assert = require('node:assert/strict');
const { db, request, token } = require('./support');

const { mail } = require('./support');
const fs = require('node:fs');
const vm = require('node:vm');

// Run the form methods with real HTTP responses and in-memory browser storage.
function form(page, context) {
  const html = fs.readFileSync(__dirname+'/../../frontend/'+page+'.html','utf8');
  const start = html.indexOf('function '+page+'App()');
  const src = html.slice(start,html.indexOf('</script>',start));
  const fn = src.slice(0,src.lastIndexOf('};',src.indexOf('Theme'))+2);
  return vm.runInNewContext(fn+'\n}\n'+page+'App()',context);
}

test('real form handlers cover registration, login, recovery, reset and session revocation',async()=>{
  const storage=new Map();
  const context={
    location:{search:'?plan=pro'},URLSearchParams,setTimeout:()=>{},
    localStorage:{setItem:(key,value)=>storage.set(key,value),getItem:key=>storage.get(key)},
    fetch:async(url,options)=>{
      const result=await request(new URL(url).pathname.slice(4),null,options.method,JSON.parse(options.body));
      return {ok:result.status<300,json:async()=>result};
    }
  };
  const signup=form('register',context);
  const password='Example123!';
  Object.assign(signup.form,{firstname:'Test',lastname:'Admin',orgname:'Example',email:'admin@company.test',
    secondaryemail:'contact@example.test',password,confirm:password,phone:'9876543210',twofactorenabled:true});
  await signup.submitForm();
  assert.equal(signup.selectedPlan,'pro');
  await signup.confirmPlan();
  assert.ok(signup.showSuccess,signup.apiError);
  const login=form('login',context);
  Object.assign(login.form,{email:signup.form.email,password});
  await login.submitLogin();
  assert.equal(login.screen,'verify2fa',login.apiError);
  const lastCode=()=>mail.at(-1).html.match(/([0-9]{6})/)[1];
  login.twoFaOtp=lastCode();
  await login.verify2fa();
  assert.equal(context.location.href,'admin/dashboard.html',login.apiError);
  const jwt=storage.get('token');
  assert.equal((await request('/profile',jwt)).status,200);
  login.forgotWorkEmail=signup.form.email;
  login.forgotId=signup.form.secondaryemail;
  await login.submitForgot();
  assert.equal(login.screen,'otp',login.apiError);
  login.otpCode=lastCode();
  login.newPassword='Changed456!';
  await login.submitReset();
  assert.equal(login.screen,'login',login.apiError);
  assert.equal((await request('/profile',jwt)).status,401);
  login.form.password=login.newPassword;
  await login.submitLogin();
  assert.equal(login.screen,'verify2fa',login.apiError);
});

test('signup highlights the right step on email conflicts and allows correction without retyping', async () => {
  const signup = form('register', {
    location: { search: '?plan=pro&cycle=annual' },
    URLSearchParams,
    fetch: async (url, options) => {
      const result = await request('/auth/register', null, 'POST', JSON.parse(options.body));
      return { status: result.status, ok: result.status < 300, json: async () => result };
    }
  });
  const password = 'SamplePassword123!';
  Object.assign(signup.form, {
    firstname:'Sample', lastname:'Admin', orgname:'Signup', email:'u1@example.test',
    secondaryemail:'new-address@example.test', password, confirm:password, phone:'9876543210'
  });
  const advanceToPlan = async () => {
    await signup.submitForm();
    assert.equal(signup.step, 2);
    await signup.submitForm();
    assert.equal(signup.step, 3);
    assert.equal(signup.selectedPlan, 'pro');
    assert.equal(signup.billingCycle, 'annual');
  };

  await advanceToPlan();
  await signup.submitForm();
  assert.equal(signup.step, 1);
  assert.deepEqual(Object.keys(signup.errors), ['email']);
  assert.equal(signup.form.secondaryemail, 'new-address@example.test');

  signup.form.email = 'fixed@example.test';
  signup.form.secondaryemail = 'u2@example.test';
  await advanceToPlan();
  await signup.submitForm();
  assert.equal(signup.step, 2);
  assert.deepEqual(Object.keys(signup.errors), ['secondaryemail']);
  assert.equal(signup.form.email, 'fixed@example.test');

  signup.form.secondaryemail = ' FIXED@example.test ';
  await signup.submitForm();
  assert.equal(signup.step, 2);
  assert.match(signup.errors.secondaryemail, /different/);

  signup.form.secondaryemail = 'new-address@example.test';
  await signup.submitForm();
  assert.equal(signup.step, 3);
  await signup.submitForm();
  assert.equal(signup.showSuccess, true, signup.apiError);
  assert.equal(Object.keys(signup.errors).length, 0);
});
