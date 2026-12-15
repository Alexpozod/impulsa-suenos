import {registerHooks} from "node:module"
import test from "node:test"
import assert from "node:assert/strict"
const stub = src => ({shortCircuit:true,url:"data:text/javascript,"+encodeURIComponent(src)})
registerHooks({resolve(name,ctx,next){
  if(name==="next/server") return stub("export const NextResponse=Response")
  if(name==="@supabase/supabase-js") return stub("export const createClient=()=>globalThis.db")
  if(name.endsWith("/payku/transaction")) return stub("export const validKey=()=>true, verifiedStatus=async()=>({status:globalThis.status}), confirmedFee=()=>0")
  if(name==="@/lib/raffles/payment") return stub("export const processPayment=()=>globalThis.processTest()")
  if(name.endsWith("/types")) return stub("export const QuoteInput=0, QuoteResult=0, RuleContext=0, RuleResult=0, AffiliateResult=0")
  if(name.endsWith("/promotionTypes")) return stub("export const PromotionContext=0, PromotionResult=0")
  if(name==="../commercial") return stub("export const resolveCommercial=()=>globalThis.commercial")
  if(name.startsWith(".")&&!name.endsWith(".ts")) name+=".ts"
  return next(name,ctx)
}})
let lease=false, runs=0, order={}, coupon=null
const payment={status:"approved",id:"p",provider_payment_id:"k"}
globalThis.status="success"
globalThis.processTest=async()=>{
  runs++
  await new Promise(r=>setTimeout(r,5))
  payment.processed_at="done"
  return {success:true,status:"completed"}
}
globalThis.db={
 schema(){return this},
 async rpc(){if(lease)return {data:false};lease=true;return {data:true}},
 from(table){
  return {
    select(){return this},eq(){return this},or(){return this},
    delete(){lease=false;return this},
    in(_,types){return types.includes("bundle")?{data:[
      {type:"bundle",priority:100,raffle_id:"other",bonus_quantity:50},
      {type:"bundle",priority:1,raffle_id:"r",bonus_quantity:4,discount_type:"fixed",discount_value:1000}
    ]}:this},
    single(){return {data:table==="raffles"?{ticket_price_clp:5000,status:"active"}:{...payment}}},
    maybeSingle(){return {data:table==="orders"?{metadata:order}:coupon}}
  }
 }
}
const {POST}=await import("../../app/api/raffles/webhook/payku/route.ts")
const {calculateQuote}=await import("../../lib/raffles/quote/calculateQuote.ts")
const {getAffiliateCommissionContext:context}=await import("../../lib/raffles/affiliate/getAffiliateCommissionContext.ts")
const request=()=>POST(new Request("https://localhost/",{method:"POST",body:'{"payment_key":"k"}'}))
test("50 simultaneous verified notifications and a replay run finalization once",async()=>{
  const original=console.error
  console.error=()=>{}
  try {
    const replies=await Promise.all(Array.from({length:50},request))
    assert.equal(replies.filter(r=>r.ok).length,1)
    assert.equal((await request()).status,200)
    assert.equal(runs,1)
    assert.equal(lease,false)
  } finally {console.error=original}
})
test("declined card does not finalize or cancel",async()=>{
  delete payment.processed_at
  globalThis.status="rejected"
  const before=runs
  await request()
  assert.equal(runs,before)
  assert.equal(payment.processed_at,undefined)
})
test("affiliate, coupon and bundle use independent maxima, isolated by raffle",async()=>{
  globalThis.commercial={type:"affiliate",metadata:{found:true,affiliateCode:"A",bonusQuantity1:3}}
  const input={raffleId:"r",quantity:1,commercialCode:"A"}
  coupon={type:"coupon",code:"A",value_type:"percentage",value:30}
  let quote=await calculateQuote(input)
  assert.equal(quote.total,3500)
  assert.equal(quote.bonusQuantity,4)
  coupon=null
  quote=await calculateQuote(input)
  assert.equal(quote.bonusQuantity,4)
  assert.equal(quote.total,4000)
  globalThis.commercial={type:"coupon",metadata:{found:true,bonusQuantity:6}}
  quote=await calculateQuote(input)
  assert.equal(quote.bonusQuantity,6)
  assert.equal(quote.affiliate,null)
})
test("only manual code with matching order snapshot earns commission",async()=>{
  order={tracking:{affiliateCode:"A",referralCode:"A"},quote:{affiliate:{id:"42",code:"A",commissionType:"percentage",commissionValue:12}}}
  assert.equal(await context("o"),null)
  order.tracking.commercialCode=" a "
  assert.equal((await context("o")).affiliate.commissionPercent,12)
  order.tracking.commercialCode="B"
  await assert.rejects(context("o"),/invalid_order_affiliate/)
  order.quote.affiliate=null
  assert.equal(await context("o"),null)
})
