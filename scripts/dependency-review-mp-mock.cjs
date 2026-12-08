const assert = require("node:assert/strict");
const {createRequire} = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const sdkPath = require.resolve("mercadopago");
const sdkRequire = createRequire(sdkPath);
const calls = [];
const responseData = (url) => url.includes("/checkout/preferences") ? {id:"fixture-pref",init_point:"https://example.invalid/checkout"} : {id:123456,status:"approved",transaction_amount:2500,currency_id:"CLP"};
const mockFetch = async (input,init={}) => {
 const url = typeof input === "string" ? input : input.url || String(input);
 assert.equal(new URL(url).hostname,"api.mercadopago.com");
 assert.ok(url.includes("/checkout/preferences") || url.includes("/v1/payments/123456"));
 calls.push({url,method:init.method || input.method || "GET",body:init.body || null});
 return new Response(JSON.stringify(responseData(url)),{status:200,headers:{"content-type":"application/json"}});
};
global.fetch=mockFetch;
try {
 const fpath=sdkRequire.resolve("node-fetch");
 const orig=sdkRequire("node-fetch");
 const wrapped=async(input,init={})=>{
  const res=await mockFetch(input,init);
  return new orig.Response(await res.text(),{status:200,headers:{"content-type":"application/json"}});
 };
 Object.assign(wrapped,orig);
 wrapped.default=wrapped;
 require.cache[fpath].exports=wrapped;
} catch(e) {if(e.code!=="MODULE_NOT_FOUND")throw e;}
for(const name of ["node:http","node:https"]) {
 const m=require(name);
 m.request=m.get=()=>{throw new Error("Network disabled in SDK test")};
}
const sdk=require("mercadopago");
(async()=>{
 const client=new sdk.MercadoPagoConfig({accessToken:"TEST-placeholder-no-real-credentials"});
 const created=await new sdk.Preference(client).create({body:{items:[{id:"fixture",title:"Fixture",quantity:1,unit_price:2500,currency_id:"CLP"}]}});
 const payment=await new sdk.Payment(client).get({id:"123456"});
 assert.equal(created.id,"fixture-pref");
 assert.equal(payment.status,"approved");
 assert.equal(payment.transaction_amount,2500);
 assert.equal(calls.length,2);
 assert.equal(calls[0].method.toUpperCase(),"POST");
 assert.equal(calls[1].method.toUpperCase(),"GET");
 assert.equal(JSON.parse(calls[0].body).items[0].currency_id,"CLP");
 console.log("Mocked Preference.create and Payment.get passed; no provider requests");
})().catch(e=>{console.error(e);process.exitCode=1});
