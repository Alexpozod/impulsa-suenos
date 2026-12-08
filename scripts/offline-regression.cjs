const assert=require('node:assert/strict');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {createHash}=require('node:crypto');
const base='http://127.0.0.1:3000';
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,'http://127.0.0.1:54321');
assert.equal(process.env.SUPABASE_SERVICE_ROLE_KEY,'fixture-service-not-a-real-key');
assert.equal(process.env.MERCADOPAGO_ACCESS_TOKEN,'TEST-placeholder-no-real-credentials');
const id='00000000-0000-4000-8000-000000000001';
const receipt='a'.repeat(64);
const payment={campaign_id:id,amount:2000,tip:500,status:'approved',metadata:{receipt_hash:createHash('sha256').update(receipt).digest('hex')}};
const rows=[['payment',2000],['fee_mp',95],['fee_platform',340],['fee_platform_iva',64.6],['tip',500],['creator_net',1500.4]].map(([type,amount])=>({type,amount,campaign_id:id,status:'confirmed'}));
let completeLedger=true;
const user={id,email:'fixture@example.invalid',aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z',is_anonymous:false};
let writes=0,tests=0;
const mock=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
 if(req.method==='POST'&&u.pathname==='/rest/v1/rpc/is_admin_email')return json(200,false);
 if(req.method!=='GET'&&req.method!=='HEAD'){writes++;return json(405,{message:'Fixture forbids mutations'})}
 if(u.pathname==='/auth/v1/user')return req.headers.authorization==='Bearer fixture-user'?json(200,user):json(401,{message:'invalid fixture token'});
 if(u.pathname==='/rest/v1/admin_users')return json(200,[]);
 if(u.pathname==='/rest/v1/payments')return json(200,u.searchParams.get('payment_id')==='eq.123456'?[payment]:[]);
 if(u.pathname==='/rest/v1/financial_ledger')return json(200,completeLedger?rows:rows.slice(0,5));
 if(u.pathname==='/rest/v1/campaigns')return json(200,[{id,title:'Fixture campaign',status:'active'}]);
 return json(404,{message:'Unimplemented mock route'});
});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
let next;
async function test(name,path,status,opts={},check){
 const res=await fetch(base+path,{redirect:'manual',...opts});
 const body=await res.text();
 assert.equal(res.status,status,name+': '+body.slice(0,120));
 if(check)check(JSON.parse(body),res);
 console.log('PASS '+name); tests++;
}
const post={method:'POST',headers:{'content-type':'application/json'},body:'{}'};
const token={Authorization:'Bearer fixture-user'};
(async()=>{
 await new Promise((resolve,reject)=>{mock.once('error',reject);mock.listen(54321,'127.0.0.1',resolve)});
 next=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p','3000'],{stdio:'inherit'});
 let ready=false;
 for(let i=0;i<60;i++){try{if((await fetch(base+'/login')).ok){ready=true;break}}catch{}await pause(500)}
 assert.ok(ready,'Next failed to start');
 await test('Crowdfunding home','/',200);
 await test('Crowdfunding login','/login',200);
 await test('Raffles home','/raffles',200);
 await test('Raffles login','/raffles/login',200);
 await test('Admin list without session','/api/admin/users',401);
 await test('Wallet without session','/api/campaign-wallet',401);
 await test('Raffles orders without session','/api/admin/raffles/orders',401);
 await test('KYC submit without session','/api/kyc/submit',401,post);
 await test('Signed document without session','/api/storage/signed-url',401,post);
 await test('Upload without session','/api/upload',401,post);
 await test('Unsigned provider notification','/api/webhook?type=payment&data.id=123456',401,post,b=>assert.equal(b.error,'invalid_signature'));
 await test('Invalid payment input','/api/create-payment',400,post);
 await test('Normal user cannot access admin list','/api/admin/users',403,{headers:token});
 await test('Normal user cannot obtain signed documents','/api/storage/signed-url',403,{...post,headers:{...post.headers,...token}});
 const pending=b=>{assert.equal(b.status,'unconfirmed');assert.equal(b.amount,0);assert.equal(b.campaign,undefined)};
 await test('Missing receipt does not expose payment','/api/payment-info?payment_id=123456',200,{},pending);
 await test('Wrong receipt does not expose payment','/api/payment-info?payment_id=123456&receipt='+'b'.repeat(64),200,{},pending);
 completeLedger=false;
 await test('Incomplete ledger cannot confirm payment','/api/payment-info?payment_id=123456&receipt='+receipt,200,{},pending);
 completeLedger=true;
 await test('Correct receipt and six movements confirm fixture','/api/payment-info?payment_id=123456&receipt='+receipt,200,{},(b,res)=>{assert.equal(b.status,'confirmed');assert.equal(b.amount,2000);assert.deepEqual(b.campaign,{id,title:'Fixture campaign'});assert.match(res.headers.get('cache-control')||'',/no-store/)});
 assert.equal(writes,0,'Unexpected mock mutations');
 console.log('PASS '+tests+' tests; zero mutations; no external network');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>{next?.kill('SIGTERM');mock.close()});
